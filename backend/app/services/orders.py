"""Бизнес-логика заказов: создание, оплата, смена статуса."""

from __future__ import annotations

import asyncio
import logging
import secrets
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from ..catalog import Package
from ..models import Order, OrderStatus, Payment, PaymentStatus, User
from . import notify, stats

log = logging.getLogger(__name__)

_ALPHABET = "ACDEFGHJKLMNPQRSTUVWXYZ2345679"
_background: set[asyncio.Task] = set()


def spawn(coro) -> None:
    """Фоновая отправка уведомлений, чтобы не задерживать ответ API."""
    task = asyncio.create_task(coro)
    _background.add(task)
    task.add_done_callback(_background.discard)


def generate_order_no() -> str:
    tail = "".join(secrets.choice(_ALPHABET) for _ in range(6))
    return f"KM-{datetime.now(UTC):%y%m%d}-{tail}"


async def get_by_no(session: AsyncSession, order_no: str) -> Order | None:
    return (
        await session.execute(select(Order).where(Order.order_no == order_no))
    ).scalar_one_or_none()


async def create_order(
    session: AsyncSession,
    user: User,
    package: Package,
    *,
    pubg_uid: str,
    pubg_nickname: str | None,
) -> Order:
    for _ in range(5):
        order = Order(
            order_no=generate_order_no(),
            user_id=user.id,
            uc_amount=package.uc,
            price_rub=package.price,
            pubg_uid=pubg_uid,
            pubg_nickname=pubg_nickname,
            status=OrderStatus.awaiting_payment,
        )
        session.add(order)
        try:
            await session.flush()
            break
        except IntegrityError:
            await session.rollback()
            continue
    else:
        raise RuntimeError("не удалось сгенерировать номер заказа")

    order.user = user
    await stats.on_order_created(session, order)
    await session.commit()
    # После commit перечитываем связи eagerly, чтобы FastAPI не вызвал
    # async lazy-load во время response validation (MissingGreenlet).
    fresh = await get_by_no(session, order.order_no)
    result = fresh or order
    spawn(notify.notify_new_order(result))
    return result


async def mark_paid(session: AsyncSession, order: Order, payment: Payment) -> Order:
    """Отмечает заказ оплаченным. Идемпотентна: повторный вызов ничего не меняет."""
    if payment.status is PaymentStatus.paid and order.status is not OrderStatus.awaiting_payment:
        return order

    now = datetime.now(UTC)
    payment.status = PaymentStatus.paid
    payment.paid_at = payment.paid_at or now

    if order.status is OrderStatus.awaiting_payment:
        old = order.status
        order.status = OrderStatus.paid
        order.paid_at = now
        order.payment_method = payment.method

        user = order.user
        user.total_spent = Decimal(user.total_spent) + Decimal(order.price_rub)

        await stats.on_order_paid(session, order)
        await session.commit()
        spawn(notify.notify_status_change(order, old, actor="оплата"))
        spawn(notify.notify_user_status(order))
    else:
        await session.commit()
    return order


async def set_status(
    session: AsyncSession,
    order: Order,
    new_status: OrderStatus,
    *,
    actor: str | None = None,
    note: str | None = None,
) -> Order:
    old = order.status
    if old is new_status and note is None:
        return order

    now = datetime.now(UTC)
    order.status = new_status
    if note is not None:
        order.admin_note = note

    if new_status is OrderStatus.completed and order.completed_at is None:
        order.completed_at = now
        await stats.on_order_completed(session, order)
    if new_status is OrderStatus.paid and order.paid_at is None:
        order.paid_at = now
        await stats.on_order_paid(session, order)

    if new_status is OrderStatus.cancelled:
        for payment in order.payments:
            if payment.status is PaymentStatus.pending:
                payment.status = PaymentStatus.expired

    await session.commit()
    if old is not new_status:
        spawn(notify.notify_status_change(order, old, actor=actor))
        spawn(notify.notify_user_status(order))
    return order

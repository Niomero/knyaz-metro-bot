"""Пополнение пользовательского баланса через Telegram Stars и CryptoBot."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import ROUND_CEILING, Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models import BalanceTopUp, PaymentMethod, PaymentStatus, User
from . import cryptobot, telegram

PAYLOAD_PREFIX = "knyaz:topup:"


def topup_id_from_payload(payload: str | None) -> int | None:
    if not payload or not payload.startswith(PAYLOAD_PREFIX):
        return None
    value = payload.removeprefix(PAYLOAD_PREFIX)
    return int(value) if value.isdigit() else None


def stars_for(amount_rub: Decimal) -> int:
    rate = settings.stars_rub_rate or Decimal("1")
    return max(1, int((Decimal(amount_rub) / rate).to_integral_value(rounding=ROUND_CEILING)))


async def get_by_id(session: AsyncSession, topup_id: int) -> BalanceTopUp | None:
    return await session.get(BalanceTopUp, topup_id)


async def list_for_user(session: AsyncSession, user_id: int, limit: int = 20) -> list[BalanceTopUp]:
    return list(
        (
            await session.execute(
                select(BalanceTopUp)
                .where(BalanceTopUp.user_id == user_id)
                .order_by(BalanceTopUp.created_at.desc())
                .limit(limit)
            )
        ).scalars()
    )


async def create(
    session: AsyncSession,
    user: User,
    amount_rub: Decimal,
    method: PaymentMethod,
) -> BalanceTopUp:
    topup = BalanceTopUp(
        user_id=user.id,
        method=method,
        status=PaymentStatus.pending,
        amount=Decimal("0"),
        currency="RUB",
        amount_rub=amount_rub,
    )
    session.add(topup)
    await session.flush()
    payload = f"{PAYLOAD_PREFIX}{topup.id}"

    if method is PaymentMethod.stars:
        amount = Decimal(stars_for(amount_rub))
        currency = "XTR"
        invoice_url = await telegram.create_stars_invoice_link(
            title=f"Пополнение баланса · {amount_rub:.0f} ₽",
            description=f"Knyaz Metro · пополнение баланса на {amount_rub:.2f} ₽",
            payload=payload,
            stars=int(amount),
        )
        external_id = None
        raw = None
    else:
        amount, currency, invoice_url, external_id, raw = await cryptobot.create_topup_invoice(
            amount_rub=amount_rub, payload=payload
        )

    topup.amount = amount
    topup.currency = currency
    topup.invoice_url = invoice_url
    topup.external_id = external_id
    topup.payload = payload
    topup.raw = raw
    await session.commit()
    fresh = await get_by_id(session, topup.id)
    return fresh or topup


async def reconcile_crypto(
    session: AsyncSession, topup: BalanceTopUp
) -> BalanceTopUp:
    if (
        topup.method is not PaymentMethod.crypto
        or topup.status is not PaymentStatus.pending
        or not topup.external_id
        or not cryptobot.configured()
    ):
        return topup
    invoice = await cryptobot.get_invoice(topup.external_id)
    if invoice and invoice.get("status") == "paid":
        return await mark_paid(session, topup.id, raw=invoice) or topup
    return topup


async def mark_paid(
    session: AsyncSession,
    topup_id: int,
    *,
    raw: dict | None = None,
) -> BalanceTopUp | None:
    topup = (
        await session.execute(
            select(BalanceTopUp)
            .where(BalanceTopUp.id == topup_id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if topup is None:
        return None
    if topup.status is PaymentStatus.paid:
        return topup

    topup.status = PaymentStatus.paid
    topup.paid_at = topup.paid_at or datetime.now(UTC)
    if raw is not None:
        topup.raw = raw
    user = await session.get(User, topup.user_id, with_for_update=True)
    if user is not None:
        user.balance = Decimal(user.balance) + Decimal(topup.amount_rub)
    await session.commit()
    return topup


async def mark_paid_by_external_id(
    session: AsyncSession, external_id: str, *, raw: dict | None = None
) -> BalanceTopUp | None:
    topup = (
        await session.execute(
            select(BalanceTopUp).where(BalanceTopUp.external_id == external_id)
        )
    ).scalar_one_or_none()
    return await mark_paid(session, topup.id, raw=raw) if topup else None

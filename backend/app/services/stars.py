"""Оплата через Telegram Stars (валюта XTR)."""

from __future__ import annotations

import logging
from decimal import ROUND_CEILING, Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models import Order, Payment, PaymentMethod, PaymentStatus
from . import telegram

log = logging.getLogger(__name__)

# Payload, который Telegram вернёт в successful_payment.
PAYLOAD_PREFIX = "knyaz"


def stars_for(price_rub: Decimal) -> int:
    """Сколько Stars просить за сумму в рублях (курс STARS_RUB_RATE)."""
    rate = settings.stars_rub_rate or Decimal("1")
    stars = (Decimal(price_rub) / rate).to_integral_value(rounding=ROUND_CEILING)
    return max(1, int(stars))


def payload_for(order: Order) -> str:
    return f"{PAYLOAD_PREFIX}:{order.order_no}"


def order_no_from_payload(payload: str) -> str | None:
    if not payload or not payload.startswith(PAYLOAD_PREFIX + ":"):
        return None
    return payload.split(":", 1)[1] or None


async def create_invoice(session: AsyncSession, order: Order) -> Payment:
    stars = stars_for(order.price_rub)
    payload = payload_for(order)

    link = await telegram.create_stars_invoice_link(
        title=f"{order.uc_amount} UC · PUBG Mobile",
        description=(
            f"Knyaz Metro · пакет {order.uc_amount} UC для PUBG Mobile. "
            f"UID {order.pubg_uid}. Заказ {order.order_no}."
        ),
        payload=payload,
        stars=stars,
    )

    payment = Payment(
        order_id=order.id,
        method=PaymentMethod.stars,
        status=PaymentStatus.pending,
        amount=Decimal(stars),
        currency="XTR",
        amount_rub=Decimal(order.price_rub),
        invoice_url=link,
        payload=payload,
    )
    session.add(payment)
    await session.flush()
    log.info("Stars-счёт для %s: %s XTR", order.order_no, stars)
    return payment

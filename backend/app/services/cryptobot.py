"""Оплата через CryptoBot (Crypto Pay API)."""

from __future__ import annotations

import hashlib
import hmac
import logging
from decimal import ROUND_UP, Decimal

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models import Order, Payment, PaymentMethod, PaymentStatus
from .stars import payload_for

log = logging.getLogger(__name__)

API_BASE = "https://pay.crypt.bot/api"
_TIMEOUT = httpx.Timeout(30.0, connect=15.0)


class CryptoBotError(RuntimeError):
    pass


def configured() -> bool:
    return bool(settings.cryptobot_token)


def amount_for(price_rub: Decimal) -> Decimal:
    """Сумма в активе CryptoBot по курсу CRYPTOBOT_RUB_RATE."""
    rate = settings.cryptobot_rub_rate or Decimal("1")
    return (Decimal(price_rub) / rate).quantize(Decimal("0.01"), rounding=ROUND_UP)


async def _call(method: str, payload: dict) -> dict:
    if not configured():
        raise CryptoBotError("CRYPTOBOT_TOKEN не настроен")
    headers = {"Crypto-Pay-API-Token": settings.cryptobot_token}
    async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
        resp = await client.post(f"{API_BASE}/{method}", json=payload, headers=headers)
    try:
        body = resp.json()
    except ValueError as exc:
        raise CryptoBotError(f"{method}: не-JSON ответ HTTP {resp.status_code}") from exc
    if not body.get("ok"):
        raise CryptoBotError(f"{method}: {body.get('error')}")
    return body["result"]


async def create_invoice(session: AsyncSession, order: Order) -> Payment:
    asset = settings.cryptobot_asset
    amount = amount_for(order.price_rub)
    payload = payload_for(order)

    result = await _call(
        "createInvoice",
        {
            "asset": asset,
            "amount": str(amount),
            "description": (
                f"Knyaz Metro · {order.uc_amount} UC · заказ {order.order_no}"
            ),
            "payload": payload,
            "allow_comments": False,
            "allow_anonymous": False,
            "expires_in": 3600,
        },
    )

    payment = Payment(
        order_id=order.id,
        method=PaymentMethod.crypto,
        status=PaymentStatus.pending,
        amount=amount,
        currency=asset,
        amount_rub=Decimal(order.price_rub),
        invoice_url=result.get("bot_invoice_url") or result.get("pay_url"),
        external_id=str(result.get("invoice_id")),
        payload=payload,
        raw=result,
    )
    session.add(payment)
    await session.flush()
    log.info("CryptoBot-счёт для %s: %s %s", order.order_no, amount, asset)
    return payment


async def create_topup_invoice(
    *, amount_rub: Decimal, payload: str
) -> tuple[Decimal, str, str | None, str | None, dict]:
    asset = settings.cryptobot_asset
    amount = amount_for(amount_rub)
    result = await _call(
        "createInvoice",
        {
            "asset": asset,
            "amount": str(amount),
            "description": f"Knyaz Metro · пополнение баланса на {amount_rub:.2f} ₽",
            "payload": payload,
            "allow_comments": False,
            "allow_anonymous": False,
            "expires_in": 3600,
        },
    )
    return (
        amount,
        asset,
        result.get("bot_invoice_url") or result.get("pay_url"),
        str(result.get("invoice_id")) if result.get("invoice_id") is not None else None,
        result,
    )


async def get_invoice(invoice_id: str) -> dict | None:
    invoices = await _call(
        "getInvoices", {"invoice_ids": str(invoice_id), "count": 1}
    )
    return invoices[0] if invoices else None


def verify_webhook(body: bytes, signature: str | None) -> bool:
    """Подпись вебхука: HMAC-SHA256(body, key=SHA256(api_token))."""
    if not signature or not configured():
        return False
    secret = hashlib.sha256(settings.cryptobot_token.encode()).digest()
    expected = hmac.new(secret, body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)

"""Создание счетов и приём подтверждений оплаты."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Header, HTTPException, Request, status
from sqlalchemy import select

from ..deps import CurrentUser, SessionDep
from ..models import BalanceTopUp, Order, OrderStatus, Payment, PaymentMethod, PaymentStatus
from ..schemas import PaymentCreate, PaymentInvoiceOut
from ..services import cryptobot, orders as orders_service, stars, topups

log = logging.getLogger(__name__)
router = APIRouter(prefix="/payments", tags=["payments"])


@router.post("", response_model=PaymentInvoiceOut, summary="Создать оплату")
async def create_payment(
    payload: PaymentCreate, session: SessionDep, user: CurrentUser
) -> PaymentInvoiceOut:
    order = await orders_service.get_by_no(session, payload.order_no)
    if order is None or order.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Заказ не найден")
    if order.status is not OrderStatus.awaiting_payment:
        raise HTTPException(status.HTTP_409_CONFLICT, "Заказ уже оплачен или закрыт")

    # Переиспользуем ещё живой счёт тем же способом, чтобы не плодить инвойсы.
    for existing in order.payments:
        if existing.method is payload.method and existing.status is PaymentStatus.pending:
            return _to_invoice(existing)

    if payload.method is PaymentMethod.stars:
        payment = await stars.create_invoice(session, order)
        open_with = "telegram-invoice"
    else:
        if not cryptobot.configured():
            raise HTTPException(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "CryptoBot не настроен: нужен CRYPTOBOT_TOKEN",
            )
        payment = await cryptobot.create_invoice(session, order)
        open_with = "external-link"

    order.payment_method = payload.method
    await session.commit()
    return _to_invoice(payment, open_with=open_with)


def _to_invoice(payment: Payment, *, open_with: str | None = None) -> PaymentInvoiceOut:
    if open_with is None:
        open_with = (
            "telegram-invoice" if payment.method is PaymentMethod.stars else "external-link"
        )
    return PaymentInvoiceOut(
        payment_id=payment.id,
        method=payment.method,
        amount=payment.amount,
        currency=payment.currency,
        amount_rub=payment.amount_rub,
        invoice_url=payment.invoice_url,
        open_with=open_with,
    )


@router.post("/cryptobot/webhook", include_in_schema=False)
async def cryptobot_webhook(
    request: Request,
    session: SessionDep,
    crypto_pay_api_signature: str | None = Header(default=None),
) -> dict:
    body = await request.body()
    if not cryptobot.verify_webhook(body, crypto_pay_api_signature):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Неверная подпись вебхука")

    data = await request.json()
    if data.get("update_type") != "invoice_paid":
        return {"ok": True, "ignored": data.get("update_type")}

    invoice = data.get("payload") or {}
    invoice_id = str(invoice.get("invoice_id") or "")
    topup = (
        await session.execute(
            select(BalanceTopUp).where(
                BalanceTopUp.external_id == invoice_id,
                BalanceTopUp.method == PaymentMethod.crypto,
            )
        )
    ).scalar_one_or_none()
    if topup is not None:
        await topups.mark_paid(session, topup.id, raw=invoice)
        return {"ok": True, "topup_id": topup.id}

    payment = (
        await session.execute(
            select(Payment).where(
                Payment.external_id == invoice_id,
                Payment.method == PaymentMethod.crypto,
            )
        )
    ).scalar_one_or_none()
    if payment is None:
        log.warning("вебхук CryptoBot для неизвестного инвойса %s", invoice_id)
        return {"ok": True, "unknown_invoice": invoice_id}

    payment.raw = invoice
    order = await session.get(Order, payment.order_id)
    if order is not None:
        await orders_service.mark_paid(session, order, payment)
    return {"ok": True}

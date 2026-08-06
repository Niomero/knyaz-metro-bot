"""Telegram-бот: /start и закрытие цикла оплаты Telegram Stars."""

from __future__ import annotations

import logging
from decimal import Decimal

from sqlalchemy import select
from telegram import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    Update,
    WebAppInfo,
)
from telegram.ext import (
    Application,
    ApplicationBuilder,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    PreCheckoutQueryHandler,
    filters,
)

from ..config import settings
from ..db import SessionLocal
from ..models import OrderStatus, Payment, PaymentMethod, PaymentStatus
from ..services import orders as orders_service, stars, topups

log = logging.getLogger(__name__)

START_TEXT = (
    "Knyaz Metro\n\n"
    "Лучший магазин UC в PUBG Mobile.\n\n"
    "Создано при поддержке: @NeverProjects"
)


def webapp_url() -> str:
    """Ссылка на мини-приложение: явная настройка или собственный домен сервиса."""
    return settings.webapp_url or settings.public_url or "https://example.com"


def _start_markup() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    "🚀 Открыть приложение", web_app=WebAppInfo(webapp_url())
                )
            ],
            [InlineKeyboardButton("📢 Канал", url=settings.channel_url)],
        ]
    )


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    chat = update.effective_chat
    if chat is not None:
        log.info("/start от chat_id=%s", chat.id)
    if update.message is not None:
        await update.message.reply_text(START_TEXT, reply_markup=_start_markup())


async def precheckout(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Telegram ждёт ответ в течение 10 секунд, иначе платёж отменяется."""
    query = update.pre_checkout_query
    if query is None:
        return

    topup_id = topups.topup_id_from_payload(query.invoice_payload)
    if topup_id is not None:
        async with SessionLocal() as session:
            topup = await topups.get_by_id(session, topup_id)
            if topup is None or topup.status is not PaymentStatus.pending:
                await query.answer(ok=False, error_message="Пополнение уже закрыто")
            else:
                await query.answer(ok=True)
        return

    order_no = stars.order_no_from_payload(query.invoice_payload or "")
    if order_no is None:
        await query.answer(ok=False, error_message="Некорректный счёт")
        return

    async with SessionLocal() as session:
        order = await orders_service.get_by_no(session, order_no)
        if order is None:
            await query.answer(ok=False, error_message="Заказ не найден")
            return
        if order.status is not OrderStatus.awaiting_payment:
            await query.answer(ok=False, error_message="Заказ уже оплачен или закрыт")
            return

    await query.answer(ok=True)


async def successful_payment(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Stars оплачены — проводим заказ."""
    message = update.message
    payment_info = message.successful_payment if message is not None else None
    if payment_info is None:
        return

    topup_id = topups.topup_id_from_payload(payment_info.invoice_payload)
    if topup_id is not None:
        async with SessionLocal() as session:
            await topups.mark_paid(
                session,
                topup_id,
                raw={
                    "telegram_payment_charge_id": payment_info.telegram_payment_charge_id,
                    "provider_payment_charge_id": payment_info.provider_payment_charge_id,
                    "total_amount": payment_info.total_amount,
                    "currency": payment_info.currency,
                },
            )
        if message is not None:
            await message.reply_text("✅ Баланс пополнен. Средства доступны в профиле.")
        return

    order_no = stars.order_no_from_payload(payment_info.invoice_payload or "")
    if order_no is None:
        log.warning("successful_payment с чужим payload: %r", payment_info.invoice_payload)
        return

    async with SessionLocal() as session:
        order = await orders_service.get_by_no(session, order_no)
        if order is None:
            log.warning("оплата за неизвестный заказ %s", order_no)
            return

        payment = (
            await session.execute(
                select(Payment)
                .where(
                    Payment.order_id == order.id,
                    Payment.method == PaymentMethod.stars,
                )
                .order_by(Payment.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()

        if payment is None:
            # Счёт мог быть создан вне приложения — фиксируем платёж по факту.
            payment = Payment(
                order_id=order.id,
                method=PaymentMethod.stars,
                status=PaymentStatus.pending,
                amount=Decimal(payment_info.total_amount),
                currency=payment_info.currency or "XTR",
                amount_rub=Decimal(order.price_rub),
                payload=payment_info.invoice_payload,
            )
            session.add(payment)
            await session.flush()

        payment.raw = {
            "telegram_payment_charge_id": payment_info.telegram_payment_charge_id,
            "provider_payment_charge_id": payment_info.provider_payment_charge_id,
            "total_amount": payment_info.total_amount,
            "currency": payment_info.currency,
        }
        await orders_service.mark_paid(session, order, payment)

    if message is not None:
        await message.reply_text(
            f"✅ Оплата получена. Заказ {order_no} принят в работу — "
            "UC будут начислены в ближайшее время."
        )


async def unknown(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if update.message is not None:
        await update.message.reply_text(
            "Откройте магазин кнопкой ниже.", reply_markup=_start_markup()
        )


def build_application() -> Application:
    """Собирает PTB Application с щедрыми таймаутами (Render бывает медленным)."""
    app: Application = (
        ApplicationBuilder()
        .token(settings.bot_token)
        .connect_timeout(30)
        .read_timeout(30)
        .write_timeout(30)
        .pool_timeout(30)
        .build()
    )
    register(app)
    return app


def register(app: Application) -> None:
    app.add_handler(CommandHandler(["start", "help", "shop"], start))
    app.add_handler(PreCheckoutQueryHandler(precheckout))
    app.add_handler(
        MessageHandler(filters.SUCCESSFUL_PAYMENT, successful_payment)
    )
    app.add_handler(
        MessageHandler(filters.TEXT & ~filters.COMMAND & filters.ChatType.PRIVATE, unknown)
    )


__all__ = ["build_application", "register", "start", "webapp_url"]

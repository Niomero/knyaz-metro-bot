"""Уведомления в закрытый чат магазина о заказах и смене статусов."""

from __future__ import annotations

import html
import logging
from datetime import datetime
from zoneinfo import ZoneInfo

from ..catalog import EMOJI
from ..config import settings
from ..models import BalanceAdjustment, Order, OrderStatus, PaymentMethod, User
from . import telegram

log = logging.getLogger(__name__)

TZ = ZoneInfo("Europe/Moscow")

STATUS_LABEL: dict[OrderStatus, str] = {
    OrderStatus.awaiting_payment: "🟡 Ожидает оплаты",
    OrderStatus.paid: "🔵 Оплачен",
    OrderStatus.processing: "🟠 Выполняется",
    OrderStatus.completed: "🟢 Выполнен",
    OrderStatus.cancelled: "🔴 Отменён",
}

METHOD_LABEL: dict[PaymentMethod, str] = {
    PaymentMethod.stars: "⭐ Telegram Stars",
    PaymentMethod.crypto: "🪙 CryptoBot",
}

# Кастомные emoji доступны только ботам с юзернеймом, купленным на Fragment.
# Первый отказ Telegram запоминаем и дальше отправляем обычным текстом.
_custom_emoji_allowed = True


def _tg_emoji(key: str, fallback: str) -> str:
    if not _custom_emoji_allowed:
        return fallback
    return f'<tg-emoji emoji-id="{EMOJI[key]}">{fallback}</tg-emoji>'


def _strip_custom(text: str) -> str:
    import re

    return re.sub(r'<tg-emoji emoji-id="\d+">(.*?)</tg-emoji>', r"\1", text)


def _e(value: object) -> str:
    return html.escape(str(value if value not in (None, "") else "—"))


def _when(moment: datetime | None) -> str:
    if moment is None:
        return "—"
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=ZoneInfo("UTC"))
    return moment.astimezone(TZ).strftime("%d.%m.%Y %H:%M:%S МСК")


def _user_link(order: Order) -> str:
    user = order.user
    name = _e(" ".join(filter(None, [user.first_name, user.last_name])) or user.id)
    return f'<a href="tg://user?id={user.id}">{name}</a>'


async def _post(text: str) -> None:
    global _custom_emoji_allowed
    chat_id = settings.notify_chat_id
    if not chat_id:
        return
    try:
        await telegram.call(
            "sendMessage",
            chat_id=chat_id,
            text=text,
            parse_mode="HTML",
            link_preview_options={"is_disabled": True},
        )
        return
    except telegram.TelegramError as exc:
        description = (exc.description or "").lower()
        if "emoji" in description or "entities" in description:
            _custom_emoji_allowed = False
            plain = _strip_custom(text)
            await telegram.send_message(chat_id, plain)
            return
        log.warning("уведомление в %s не доставлено: %s", chat_id, exc)
    except Exception as exc:  # noqa: BLE001
        log.warning("уведомление в %s не доставлено: %s", chat_id, exc)


async def notify_new_order(order: Order) -> None:
    user = order.user
    username = f"@{user.username}" if user.username else "—"
    method = METHOD_LABEL.get(order.payment_method, "не выбран")

    text = "\n".join(
        [
            f"{_tg_emoji('cart', '🛒')} <b>НОВЫЙ ЗАКАЗ</b>",
            "",
            f"{_tg_emoji('profile', '👤')} Telegram: {_user_link(order)}",
            f"├ Username: {_e(username)}",
            f"└ Telegram ID: <code>{user.id}</code>",
            "",
            f"{_tg_emoji('rocket', '🎮')} PUBG UID: <code>{_e(order.pubg_uid)}</code>",
            f"└ Никнейм: {_e(order.pubg_nickname)}",
            "",
            f"{_tg_emoji('diamond', '💎')} Пакет: <b>{order.uc_amount:,} UC</b>".replace(
                ",", " "
            ),
            f"├ Стоимость: <b>{order.price_rub:,.0f} ₽</b>".replace(",", " "),
            f"├ Оплата: {method}",
            f"└ Статус: {STATUS_LABEL[order.status]}",
            "",
            f"{_tg_emoji('history', '🕒')} Время: {_when(order.created_at)}",
            f"{_tg_emoji('check', '🔖')} Заказ: <code>{_e(order.order_no)}</code>",
        ]
    )
    await _post(text)


async def notify_status_change(
    order: Order, old: OrderStatus, *, actor: str | None = None
) -> None:
    lines = [
        f"{_tg_emoji('shield', '🔄')} <b>СТАТУС ЗАКАЗА ИЗМЕНЁН</b>",
        "",
        f"{_tg_emoji('check', '🔖')} Заказ: <code>{_e(order.order_no)}</code>",
        f"├ Было: {STATUS_LABEL[old]}",
        f"└ Стало: <b>{STATUS_LABEL[order.status]}</b>",
        "",
        f"{_tg_emoji('diamond', '💎')} {order.uc_amount:,} UC".replace(",", " ")
        + f" — {order.price_rub:,.0f} ₽".replace(",", " "),
        f"{_tg_emoji('profile', '👤')} {_user_link(order)} · <code>{order.user.id}</code>",
        f"{_tg_emoji('rocket', '🎮')} UID: <code>{_e(order.pubg_uid)}</code>",
        f"💳 Способ оплаты: {METHOD_LABEL.get(order.payment_method, 'не выбран')}",
        f"{_tg_emoji('history', '🕒')} {_when(datetime.now(tz=TZ))}",
    ]
    if actor:
        lines.append(f"{_tg_emoji('crown', '🛡')} Изменил: {_e(actor)}")
    if order.admin_note:
        lines.append(f"💬 {_e(order.admin_note)}")
    await _post("\n".join(lines))


async def notify_user_status(order: Order) -> None:
    """Сообщение покупателю в личку о новом статусе его заказа."""
    text = "\n".join(
        [
            f"{_tg_emoji('check', '🔔')} Заказ <code>{_e(order.order_no)}</code>",
            f"<b>{STATUS_LABEL[order.status]}</b>",
            "",
            f"{order.uc_amount:,} UC".replace(",", " ")
            + f" · {order.price_rub:,.0f} ₽".replace(",", " "),
            f"PUBG UID: <code>{_e(order.pubg_uid)}</code>",
        ]
    )
    await telegram.send_message(order.user_id, text)


async def notify_balance_adjustment(
    user: User, admin: User, adjustment: BalanceAdjustment
) -> None:
    """Уведомляет закрытый чат о ручном пополнении администратором."""
    username = f"@{user.username}" if user.username else "—"
    admin_name = f"@{admin.username}" if admin.username else str(admin.id)
    text = "\n".join(
        [
            f"{_tg_emoji('wallet', '💳')} <b>РУЧНОЕ ПОПОЛНЕНИЕ БАЛАНСА</b>",
            "",
            f'{_tg_emoji("profile", "👤")} Пользователь: <a href="tg://user?id={user.id}">{_e(username)}</a>',
            f"├ Telegram ID: <code>{user.id}</code>",
            f"├ Было: <b>{adjustment.balance_before:,.2f} ₽</b>".replace(",", " "),
            f"└ Зачислено: <b>+{adjustment.amount_rub:,.2f} ₽</b>".replace(",", " "),
            "",
            f"{_tg_emoji('crown', '🛡')} Администратор: {_e(admin_name)} · <code>{admin.id}</code>",
            f"{_tg_emoji('history', '🕒')} Время: {_when(adjustment.created_at)}",
            f"💬 Причина: {_e(adjustment.reason)}",
            f"{_tg_emoji('check', '🔖')} Операция: <code>#{adjustment.id}</code>",
        ]
    )
    await _post(text)

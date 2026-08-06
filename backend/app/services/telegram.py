"""Тонкий асинхронный клиент Bot API."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from ..config import settings

log = logging.getLogger(__name__)

API = "https://api.telegram.org"
_TIMEOUT = httpx.Timeout(30.0, connect=15.0)


class TelegramError(RuntimeError):
    def __init__(self, method: str, description: str, code: int | None = None) -> None:
        super().__init__(f"{method}: {description}")
        self.method = method
        self.description = description
        self.code = code


_client: httpx.AsyncClient | None = None


def client() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(timeout=_TIMEOUT)
    return _client


async def close() -> None:
    global _client
    if _client is not None and not _client.is_closed:
        await _client.aclose()
    _client = None


async def call(method: str, **params: Any) -> Any:
    if not settings.bot_token:
        raise TelegramError(method, "BOT_TOKEN не настроен")
    url = f"{API}/bot{settings.bot_token}/{method}"
    payload = {k: v for k, v in params.items() if v is not None}
    resp = await client().post(url, json=payload)
    try:
        body = resp.json()
    except ValueError as exc:
        raise TelegramError(method, f"не-JSON ответ, HTTP {resp.status_code}") from exc
    if not body.get("ok"):
        raise TelegramError(method, str(body.get("description")), body.get("error_code"))
    return body.get("result")


async def download_file(file_path: str) -> bytes:
    url = f"{API}/file/bot{settings.bot_token}/{file_path}"
    resp = await client().get(url)
    resp.raise_for_status()
    return resp.content


async def send_message(
    chat_id: str | int,
    text: str,
    *,
    parse_mode: str | None = "HTML",
    reply_markup: dict | None = None,
    disable_notification: bool = False,
) -> dict | None:
    """Отправляет сообщение, не роняя вызывающий код при ошибке Telegram."""
    try:
        return await call(
            "sendMessage",
            chat_id=chat_id,
            text=text,
            parse_mode=parse_mode,
            reply_markup=reply_markup,
            disable_notification=disable_notification,
            link_preview_options={"is_disabled": True},
        )
    except (TelegramError, httpx.HTTPError) as exc:
        log.warning("sendMessage в %s не удалась: %s", chat_id, exc)
        return None


async def create_stars_invoice_link(
    *,
    title: str,
    description: str,
    payload: str,
    stars: int,
) -> str:
    """Ссылка на счёт в Telegram Stars (валюта XTR, provider_token не нужен)."""
    return await call(
        "createInvoiceLink",
        title=title[:32],
        description=description[:255],
        payload=payload,
        currency="XTR",
        prices=[{"label": title[:32], "amount": stars}],
    )

"""Проверка подлинности Telegram WebApp initData."""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from urllib.parse import parse_qsl

from .config import settings

# Максимальный возраст initData. Telegram рекомендует не доверять старым данным.
MAX_AGE_SECONDS = 24 * 60 * 60


class InitDataError(Exception):
    pass


@dataclass(frozen=True, slots=True)
class TelegramUser:
    id: int
    first_name: str | None = None
    last_name: str | None = None
    username: str | None = None
    language_code: str | None = None
    is_premium: bool = False
    photo_url: str | None = None


def _secret_key(bot_token: str) -> bytes:
    return hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()


def verify_init_data(init_data: str, *, bot_token: str | None = None) -> dict:
    """Проверяет подпись initData и возвращает распарсенные поля.

    Бросает InitDataError, если подпись не совпала или данные просрочены.
    """
    token = bot_token or settings.bot_token
    if not token:
        raise InitDataError("BOT_TOKEN не настроен на сервере")
    if not init_data:
        raise InitDataError("initData отсутствует")

    pairs = parse_qsl(init_data, keep_blank_values=True, strict_parsing=False)
    data = dict(pairs)
    received_hash = data.pop("hash", "")
    if not received_hash:
        raise InitDataError("в initData нет hash")

    check_string = "\n".join(f"{k}={data[k]}" for k in sorted(data))
    expected = hmac.new(
        _secret_key(token), check_string.encode(), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(expected, received_hash):
        raise InitDataError("подпись initData неверна")

    auth_date = data.get("auth_date", "0")
    if auth_date.isdigit():
        age = time.time() - int(auth_date)
        if age > MAX_AGE_SECONDS:
            raise InitDataError("initData просрочены, переоткройте приложение")

    return data


def parse_user(data: dict) -> TelegramUser:
    raw = data.get("user")
    if not raw:
        raise InitDataError("в initData нет пользователя")
    try:
        payload = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise InitDataError("не удалось разобрать поле user") from exc

    uid = payload.get("id")
    if not isinstance(uid, int):
        raise InitDataError("некорректный id пользователя")

    return TelegramUser(
        id=uid,
        first_name=payload.get("first_name"),
        last_name=payload.get("last_name"),
        username=payload.get("username"),
        language_code=payload.get("language_code"),
        is_premium=bool(payload.get("is_premium")),
        photo_url=payload.get("photo_url"),
    )


def authenticate(init_data: str) -> TelegramUser:
    return parse_user(verify_init_data(init_data))

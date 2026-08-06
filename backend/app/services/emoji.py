"""Отдача Telegram Premium custom emoji в виде Lottie JSON для WebApp.

Кастомные emoji нельзя вставить в HTML напрямую — Telegram отдаёт их
стикерами. Все 13 ID из набора анимированные (.tgs = gzip + Lottie),
поэтому распаковываем и отдаём фронтенду чистый Lottie JSON.
"""

from __future__ import annotations

import asyncio
import gzip
import json
import logging

from . import telegram

log = logging.getLogger(__name__)

# custom_emoji_id -> Lottie JSON (маленькие файлы, 2–30 КБ)
_cache: dict[str, dict] = {}
_meta: dict[str, dict] = {}
_locks: dict[str, asyncio.Lock] = {}


def _lock(key: str) -> asyncio.Lock:
    lock = _locks.get(key)
    if lock is None:
        lock = _locks[key] = asyncio.Lock()
    return lock


async def _load_meta(emoji_ids: list[str]) -> None:
    missing = [e for e in emoji_ids if e not in _meta]
    if not missing:
        return
    stickers = await telegram.call("getCustomEmojiStickers", custom_emoji_ids=missing)
    for sticker in stickers or []:
        _meta[sticker["custom_emoji_id"]] = sticker


async def prefetch(emoji_ids: list[str]) -> None:
    """Прогревает метаданные при старте, чтобы первый запрос был быстрым."""
    try:
        await _load_meta(emoji_ids)
    except Exception as exc:  # noqa: BLE001 — прогрев не должен ломать старт
        log.warning("не удалось получить метаданные custom emoji: %s", exc)


async def get_lottie(emoji_id: str) -> dict | None:
    """Lottie JSON анимированного custom emoji или None, если недоступен."""
    cached = _cache.get(emoji_id)
    if cached is not None:
        return cached

    async with _lock(emoji_id):
        if emoji_id in _cache:
            return _cache[emoji_id]

        await _load_meta([emoji_id])
        sticker = _meta.get(emoji_id)
        if not sticker:
            return None
        if not sticker.get("is_animated"):
            # Статичные emoji отдаются как изображение, см. get_static().
            return None

        file = await telegram.call("getFile", file_id=sticker["file_id"])
        raw = await telegram.download_file(file["file_path"])
        try:
            data = json.loads(gzip.decompress(raw))
        except (OSError, ValueError):
            # На всякий случай: некоторые .tgs приходят уже распакованными.
            data = json.loads(raw)
        _cache[emoji_id] = data
        return data


async def get_static(emoji_id: str) -> tuple[bytes, str] | None:
    """Байты и MIME статичного (webp/webm) custom emoji."""
    await _load_meta([emoji_id])
    sticker = _meta.get(emoji_id)
    if not sticker or sticker.get("is_animated"):
        return None
    file = await telegram.call("getFile", file_id=sticker["file_id"])
    raw = await telegram.download_file(file["file_path"])
    mime = "video/webm" if sticker.get("is_video") else "image/webp"
    return raw, mime


def known(emoji_id: str) -> dict | None:
    return _meta.get(emoji_id)

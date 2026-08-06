"""Отдача Telegram Premium custom emoji во фронтенд."""

from __future__ import annotations

import json

from fastapi import APIRouter, HTTPException, Response, status

from ..catalog import EMOJI
from ..services import emoji as emoji_service
from ..services.telegram import TelegramError

router = APIRouter(prefix="/emoji", tags=["emoji"])

# Кэшируем агрессивно: содержимое конкретного custom_emoji_id неизменно.
CACHE = "public, max-age=604800, immutable"


@router.get("", summary="Карта ролей интерфейса -> custom_emoji_id")
async def emoji_map() -> dict[str, str]:
    return EMOJI


@router.get("/{emoji_id}.json", summary="Lottie-анимация custom emoji")
async def lottie(emoji_id: str) -> Response:
    if not emoji_id.isdigit():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Некорректный emoji id")
    try:
        data = await emoji_service.get_lottie(emoji_id)
    except TelegramError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc)) from exc
    if data is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Анимация недоступна")
    return Response(
        content=json.dumps(data, separators=(",", ":")),
        media_type="application/json",
        headers={"Cache-Control": CACHE},
    )


@router.get("/{emoji_id}.bin", summary="Статичный custom emoji (webp/webm)")
async def static_emoji(emoji_id: str) -> Response:
    if not emoji_id.isdigit():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Некорректный emoji id")
    try:
        found = await emoji_service.get_static(emoji_id)
    except TelegramError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc)) from exc
    if found is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Файл недоступен")
    raw, mime = found
    return Response(content=raw, media_type=mime, headers={"Cache-Control": CACHE})

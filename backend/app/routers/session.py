"""Авторизация WebApp и каталог товаров."""

from __future__ import annotations

from fastapi import APIRouter

from ..catalog import EMOJI, PACKAGES
from ..config import settings
from ..deps import CurrentUser, SessionDep, role_of
from ..schemas import CatalogOut, PackageOut, SessionOut, UserOut

router = APIRouter(tags=["session"])


@router.post("/auth", response_model=SessionOut, summary="Авторизация Telegram WebApp")
async def auth(session: SessionDep, user: CurrentUser) -> SessionOut:
    role = await role_of(session, user)
    return SessionOut(
        user=UserOut.model_validate(user),
        is_admin=role is not None,
        role=role,
        channel_url=settings.channel_url,
        emoji=EMOJI,
    )


@router.get("/products", response_model=CatalogOut, summary="Пакеты UC")
async def products() -> CatalogOut:
    return CatalogOut(
        packages=[PackageOut(**p.as_dict()) for p in PACKAGES],
        emoji=EMOJI,
    )

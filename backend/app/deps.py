"""Зависимости FastAPI: текущий пользователь из initData и проверка админа."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .auth import InitDataError, TelegramUser, authenticate
from .config import settings
from .db import get_session
from .models import AccountStatus, Admin, AdminRole, User

SessionDep = Annotated[AsyncSession, Depends(get_session)]


def _init_data(authorization: str | None, x_init_data: str | None) -> str:
    """Принимаем `Authorization: tma <initData>` или заголовок X-Init-Data."""
    if authorization:
        scheme, _, value = authorization.partition(" ")
        if scheme.lower() in {"tma", "twa", "bearer"} and value:
            return value.strip()
    if x_init_data:
        return x_init_data.strip()
    raise HTTPException(
        status.HTTP_401_UNAUTHORIZED,
        "Нужен заголовок Authorization: tma <initData>",
    )


async def telegram_user(
    authorization: Annotated[str | None, Header()] = None,
    x_init_data: Annotated[str | None, Header(alias="X-Init-Data")] = None,
) -> TelegramUser:
    raw = _init_data(authorization, x_init_data)
    try:
        return authenticate(raw)
    except InitDataError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, str(exc)) from exc


TelegramUserDep = Annotated[TelegramUser, Depends(telegram_user)]


async def _ensure_owner_admin(session: AsyncSession, user: User) -> None:
    """ID из ADMIN_IDS получают роль owner автоматически при первом входе."""
    if user.id not in settings.owner_ids:
        return
    existing = (
        await session.execute(select(Admin).where(Admin.user_id == user.id))
    ).scalar_one_or_none()
    if existing is None:
        session.add(Admin(user_id=user.id, role=AdminRole.owner))
        await session.flush()
    elif existing.role is not AdminRole.owner:
        existing.role = AdminRole.owner


async def current_user(session: SessionDep, tg: TelegramUserDep) -> User:
    user = await session.get(User, tg.id)
    if user is None:
        user = User(id=tg.id)
        session.add(user)

    user.username = tg.username
    user.first_name = tg.first_name
    user.last_name = tg.last_name
    user.photo_url = tg.photo_url
    user.language_code = tg.language_code
    user.is_premium = tg.is_premium
    await session.flush()

    await _ensure_owner_admin(session, user)
    await session.commit()

    if user.status is AccountStatus.blocked:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Аккаунт заблокирован")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


async def admin_user(session: SessionDep, user: CurrentUser) -> User:
    admin = (
        await session.execute(select(Admin).where(Admin.user_id == user.id))
    ).scalar_one_or_none()
    if admin is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Доступ только для администраторов")
    return user


AdminUser = Annotated[User, Depends(admin_user)]


async def role_of(session: AsyncSession, user: User) -> AdminRole | None:
    admin = (
        await session.execute(select(Admin).where(Admin.user_id == user.id))
    ).scalar_one_or_none()
    return admin.role if admin else None

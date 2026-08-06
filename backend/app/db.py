"""Подключение к PostgreSQL: async engine, фабрика сессий, зависимость FastAPI."""

from __future__ import annotations

from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from .config import settings


class Base(DeclarativeBase):
    pass


def _engine_kwargs() -> dict:
    kwargs: dict = {"pool_pre_ping": True, "pool_recycle": 1800}
    # Render Postgres требует TLS; asyncpg включает его через connect_args.
    if "localhost" not in settings.database_url and "127.0.0.1" not in settings.database_url:
        kwargs["connect_args"] = {"ssl": True}
    return kwargs


if not settings.database_url:
    raise RuntimeError('DATABASE_URL не задан: укажите PostgreSQL в .env или окружении')

engine = create_async_engine(settings.database_url, **_engine_kwargs())
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def get_session() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise

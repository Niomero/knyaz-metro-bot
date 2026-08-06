"""Конфигурация приложения. Всё читается из переменных окружения."""

from __future__ import annotations

from decimal import Decimal
from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # --- Telegram ---
    bot_token: str = Field(default="", alias="BOT_TOKEN")
    channel_url: str = Field(default="https://t.me/NeverProjects", alias="CHANNEL_URL")
    webapp_url: str = Field(default="", alias="WEBAPP_URL")
    webhook_url: str = Field(default="", alias="WEBHOOK_URL")
    render_external_url: str = Field(default="", alias="RENDER_EXTERNAL_URL")

    # Закрытая группа/чат для уведомлений о заказах.
    notify_chat_id: str = Field(default="5541520395", alias="NOTIFY_CHAT_ID")

    # --- База ---
    database_url: str = Field(default="", alias="DATABASE_URL")

    # --- Доступ ---
    # Список Telegram ID владельцев через запятую. Они получают роль owner
    # при первом входе, даже если таблица admins пуста.
    admin_ids: str = Field(default="", alias="ADMIN_IDS")

    # --- Оплата ---
    # Курс: сколько рублей стоит одна Telegram Star.
    stars_rub_rate: Decimal = Field(default=Decimal("1.7"), alias="STARS_RUB_RATE")
    cryptobot_token: str = Field(default="", alias="CRYPTOBOT_TOKEN")
    cryptobot_asset: str = Field(default="USDT", alias="CRYPTOBOT_ASSET")
    # Курс рубля к активу CryptoBot (RUB за 1 единицу актива).
    cryptobot_rub_rate: Decimal = Field(default=Decimal("95"), alias="CRYPTOBOT_RUB_RATE")

    # Доля выручки, которая считается прибылью магазина (для статистики).
    profit_margin: Decimal = Field(default=Decimal("0.15"), alias="PROFIT_MARGIN")

    # --- Прочее ---
    frontend_dist: str = Field(default="", alias="FRONTEND_DIST")
    port: int = Field(default=10000, alias="PORT")

    @field_validator("database_url")
    @classmethod
    def _async_dsn(cls, v: str) -> str:
        """Render отдаёт postgres://, SQLAlchemy async ждёт postgresql+asyncpg://."""
        if not v:
            return v
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                v = "postgresql+asyncpg://" + v[len(prefix) :]
                break
        # asyncpg не понимает sslmode в query-строке, TLS включается отдельно.
        return v.replace("?sslmode=require", "").replace("&sslmode=require", "")

    @property
    def public_url(self) -> str:
        return (self.webhook_url or self.render_external_url or "").rstrip("/")

    @property
    def owner_ids(self) -> set[int]:
        out: set[int] = set()
        for chunk in self.admin_ids.replace(";", ",").split(","):
            chunk = chunk.strip()
            if chunk.lstrip("-").isdigit():
                out.add(int(chunk))
        return out


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]


settings = get_settings()

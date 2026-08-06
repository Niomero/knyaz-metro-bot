"""Точка входа: FastAPI + вебхук Telegram + раздача собранного фронтенда."""

from __future__ import annotations

import asyncio
import hashlib
import logging
import os
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from fastapi import APIRouter, FastAPI, Header, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from telegram import BotCommand, MenuButtonWebApp, Update, WebAppInfo

from .catalog import EMOJI
from .config import settings
from .db import engine
from .routers import admin, balance, emoji, orders, payments, profile, session as session_router
from .services import cryptobot, emoji as emoji_service, telegram as tg

logging.basicConfig(
    format="%(asctime)s %(name)s %(levelname)s %(message)s", level=logging.INFO
)
# httpx на INFO печатает полные URL запросов вместе с токеном бота.
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("knyaz")

WEBHOOK_PATH = "/webhook"


def webhook_secret() -> str:
    """Секрет вебхука выводим из токена: отдельную переменную держать не нужно."""
    return hashlib.sha256(settings.bot_token.encode()).hexdigest()


@asynccontextmanager
async def lifespan(app: FastAPI):
    bot_app = None
    if settings.bot_token:
        from .bot import build_application, webapp_url

        bot_app = build_application()
        await bot_app.initialize()
        app.state.bot_app = bot_app

        # Подключаем WebApp к меню бота и командам при каждом production-startup.
        try:
            target = webapp_url()
            await bot_app.bot.set_chat_menu_button(
                menu_button=MenuButtonWebApp(
                    text="Открыть магазин", web_app=WebAppInfo(target)
                )
            )
            await bot_app.bot.set_my_commands(
                [
                    BotCommand("start", "Открыть магазин"),
                    BotCommand("shop", "Открыть магазин"),
                    BotCommand("help", "Помощь"),
                ]
            )
            log.info("Telegram WebApp подключён: %s", target)
        except Exception as exc:  # noqa: BLE001
            log.warning("не удалось подключить WebApp к меню бота: %s", exc)

        public = settings.public_url
        if public:
            url = f"{public}{WEBHOOK_PATH}"
            try:
                await bot_app.bot.set_webhook(
                    url=url,
                    secret_token=webhook_secret(),
                    allowed_updates=Update.ALL_TYPES,
                    drop_pending_updates=False,
                )
                log.info("вебхук установлен: %s", url)
            except Exception as exc:  # noqa: BLE001 — сервис должен подняться всё равно
                log.warning("не удалось установить вебхук: %s", exc)
        else:
            log.warning("публичный URL неизвестен — вебхук не установлен")

        if settings.cryptobot_token and public:
            try:
                await cryptobot.set_webhook(f"{public}/api/payments/cryptobot/webhook")
                log.info("CryptoBot webhook установлен")
            except Exception as exc:  # noqa: BLE001
                log.warning("не удалось установить CryptoBot webhook: %s", exc)

        # Прогреваем кэш custom emoji, чтобы первый экран не ждал Telegram.
        asyncio.create_task(_prefetch_emoji())
    else:
        app.state.bot_app = None
        log.warning("BOT_TOKEN не задан: бот и авторизация WebApp работать не будут")

    try:
        yield
    finally:
        if bot_app is not None:
            with suppress(Exception):
                await bot_app.shutdown()
        await tg.close()
        await engine.dispose()


async def _prefetch_emoji() -> None:
    try:
        await emoji_service.prefetch(list(EMOJI.values()))
    except Exception as exc:  # noqa: BLE001
        log.warning("прогрев custom emoji не удался: %s", exc)


app = FastAPI(
    title="Knyaz Metro API",
    description="Магазин UC для PUBG Mobile — Telegram WebApp",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
)

# WebApp живёт на том же домене; CORS нужен только для локальной разработки.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api")
api.include_router(session_router.router)
api.include_router(orders.router)
api.include_router(payments.router)
api.include_router(profile.router)
api.include_router(admin.router)
api.include_router(balance.router)
api.include_router(emoji.router)


@api.get("/health", tags=["service"], summary="Проверка живости")
async def health() -> dict:
    return {
        "ok": True,
        "bot": bool(settings.bot_token),
        "db": bool(settings.database_url),
        "crypto": bool(settings.cryptobot_token),
    }


app.include_router(api)


@app.post(WEBHOOK_PATH, include_in_schema=False)
async def telegram_webhook(
    request: Request,
    x_telegram_bot_api_secret_token: str | None = Header(default=None),
) -> Response:
    bot_app = getattr(request.app.state, "bot_app", None)
    if bot_app is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Бот не инициализирован")
    if x_telegram_bot_api_secret_token != webhook_secret():
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Неверный секрет вебхука")

    update = Update.de_json(await request.json(), bot_app.bot)
    await bot_app.process_update(update)
    return Response(status_code=status.HTTP_200_OK)


# --- Статика фронтенда -------------------------------------------------------
DIST = Path(settings.frontend_dist or os.getenv("FRONTEND_DIST") or "frontend/dist")

if (DIST / "index.html").exists():
    assets = DIST / "assets"
    if assets.is_dir():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa(full_path: str) -> Response:
        """SPA-fallback: любой неизвестный путь отдаёт index.html."""
        if full_path.startswith(("api/", "webhook")):
            return JSONResponse({"detail": "Не найдено"}, status_code=404)
        candidate = (DIST / full_path).resolve()
        if full_path and candidate.is_file() and DIST.resolve() in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(DIST / "index.html")

else:  # pragma: no cover — фронтенд не собран (локальный запуск только API)

    @app.get("/", include_in_schema=False)
    async def root() -> dict:
        log.warning("сборка фронтенда не найдена в %s", DIST)
        return {"ok": True, "frontend": False, "docs": "/api/docs"}

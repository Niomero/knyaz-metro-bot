"""Knyaz Metro — минимальный Telegram-бот."""

import hashlib
import logging
import os

from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update, WebAppInfo
from telegram.ext import Application, CommandHandler, ContextTypes

# --- Настройки -------------------------------------------------------------
BOT_TOKEN = os.environ.get("BOT_TOKEN", "")
WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://example.com")
CHANNEL_URL = os.environ.get("CHANNEL_URL", "https://t.me/NeverProjects")

# Если заданы PORT и внешний URL (Render задаёт их сам) — работаем через
# webhook, иначе через long polling.
PORT = int(os.environ.get("PORT") or 0)
EXTERNAL_URL = os.environ.get("WEBHOOK_URL") or os.environ.get("RENDER_EXTERNAL_URL", "")
# ---------------------------------------------------------------------------

logging.basicConfig(
    format="%(asctime)s %(name)s %(levelname)s %(message)s", level=logging.INFO
)
# httpx на INFO печатает полные URL запросов вместе с токеном бота.
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("knyaz")

START_TEXT = (
    "Knyaz Metro\n\n"
    "Лучший магазин UC в PUBG Mobile.\n\n"
    "Создано при поддержке: @NeverProjects"
)


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    log.info("/start от chat_id=%s", update.effective_chat.id)
    keyboard = InlineKeyboardMarkup(
        [
            [InlineKeyboardButton("🚀 Открыть приложение", web_app=WebAppInfo(WEBAPP_URL))],
            [InlineKeyboardButton("📢 Канал", url=CHANNEL_URL)],
        ]
    )
    await update.message.reply_text(START_TEXT, reply_markup=keyboard)


def main() -> None:
    if not BOT_TOKEN:
        raise SystemExit("BOT_TOKEN не задан")

    app = (
        Application.builder()
        .token(BOT_TOKEN)
        .connect_timeout(30)
        .read_timeout(30)
        .write_timeout(30)
        .pool_timeout(30)
        .build()
    )
    app.add_handler(CommandHandler("start", start))

    # bootstrap_retries=-1 — не падать, если api.telegram.org ответил не сразу.
    if PORT and EXTERNAL_URL:
        secret = hashlib.sha256(BOT_TOKEN.encode()).hexdigest()
        webhook_url = f"{EXTERNAL_URL.rstrip('/')}/webhook"
        log.info("режим webhook: слушаю 0.0.0.0:%s, webhook_url=%s", PORT, webhook_url)
        app.run_webhook(
            listen="0.0.0.0",
            port=PORT,
            url_path="webhook",
            webhook_url=webhook_url,
            secret_token=secret,
            drop_pending_updates=True,
            bootstrap_retries=-1,
        )
    else:
        log.info("режим long polling (PORT=%s, EXTERNAL_URL=%r)", PORT, EXTERNAL_URL)
        app.run_polling(bootstrap_retries=-1)


if __name__ == "__main__":
    main()

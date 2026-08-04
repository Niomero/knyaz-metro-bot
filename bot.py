"""Knyaz Metro — минимальный Telegram-бот."""

import os

from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update, WebAppInfo
from telegram.ext import Application, CommandHandler, ContextTypes

# --- Настройки -------------------------------------------------------------
BOT_TOKEN = os.environ.get("BOT_TOKEN", "")
WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://example.com")
CHANNEL_URL = os.environ.get("CHANNEL_URL", "https://t.me/NeverProjects")
# ---------------------------------------------------------------------------

START_TEXT = (
    "Knyaz Metro\n\n"
    "Лучший магазин UC в PUBG Mobile.\n\n"
    "Создано при поддержке: @NeverProjects"
)


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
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

    app = Application.builder().token(BOT_TOKEN).build()
    app.add_handler(CommandHandler("start", start))
    app.run_polling()


if __name__ == "__main__":
    main()

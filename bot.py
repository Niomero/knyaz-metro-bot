"""Knyaz Metro — запуск бота отдельно от API (long polling).

В продакшене бот работает внутри FastAPI-приложения через вебхук
(`backend/app/main.py`). Этот файл нужен для локальной отладки:

    BOT_TOKEN=... python bot.py
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "backend"))

from app.bot import build_application  # noqa: E402
from app.config import settings  # noqa: E402

logging.basicConfig(
    format="%(asctime)s %(name)s %(levelname)s %(message)s", level=logging.INFO
)
# httpx на INFO печатает полные URL запросов вместе с токеном бота.
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("knyaz")


def main() -> None:
    if not settings.bot_token:
        raise SystemExit("BOT_TOKEN не задан")

    log.info("режим long polling, WebApp: %s", settings.webapp_url or "(не задан)")
    # bootstrap_retries=-1 — не падать, если api.telegram.org ответил не сразу.
    build_application().run_polling(bootstrap_retries=-1, drop_pending_updates=True)


if __name__ == "__main__":
    main()

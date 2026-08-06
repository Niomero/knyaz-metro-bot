# Knyaz Metro · PUBG Mobile UC WebApp

Премиальный Telegram WebApp-магазин UC для PUBG Mobile: React/Vite frontend, FastAPI backend, PostgreSQL, SQLAlchemy, Alembic, Telegram Stars и CryptoBot.

## Что внутри

- 16 UC-пакетов с единым каталогом цен в `backend/app/catalog.py`.
- Telegram WebApp auth с проверкой подписи `initData`.
- Оформление заказа по PUBG UID/никнейму.
- Оплата Telegram Stars и CryptoBot с идемпотентной обработкой webhook/payment events.
- Статусы `ожидает оплаты → оплачен → выполняется → выполнен/отменён`.
- История покупок, профиль и Telegram Premium custom emoji.
- Админ-панель: статистика, динамика выручки, фильтры, поиск и смена статусов.
- Уведомления в `NOTIFY_CHAT_ID` при создании заказа, оплате и смене статуса.
- SPA fallback и Docker/Render-конфигурация.

## Локальный запуск

Требования: Python 3.12+, Node.js 22+, PostgreSQL 14+.

```bash
cp .env.example .env
# заполните BOT_TOKEN, WEBAPP_URL, DATABASE_URL и при необходимости CRYPTOBOT_TOKEN
python -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.txt
cd frontend && npm install && npm run build && cd ..
cd backend && alembic upgrade head && cd ..
FRONTEND_DIST=frontend/dist python -m uvicorn backend.app.main:app --reload --port 10000
```

Для отдельной отладки бота: `python bot.py` с тем же `.env` и без запущенного webhook.

Frontend dev server: `cd frontend && npm run dev`; Vite проксирует `/api` на `127.0.0.1:10000`.

## Render

В репозитории есть `render.yaml`: он создаёт Docker Web Service и PostgreSQL. После подключения репозитория в Render задайте секретные переменные `BOT_TOKEN`, `WEBAPP_URL`, `CHANNEL_URL`, `ADMIN_IDS` (личные Telegram ID администраторов, через запятую) и, если нужна криптооплата, `CRYPTOBOT_TOKEN`. `DATABASE_URL` подставляется из базы blueprint автоматически.

`WEBAPP_URL` должен быть HTTPS-адресом сервиса. После первого deploy откройте `/api/health`, затем запустите бота и проверьте `/start`.

Никогда не коммитьте `.env`, токены GitHub/Render или bot token. Если секрет уже публиковался в чате/логе, его нужно отозвать и выпустить заново.

## API

Документация доступна на `/api/docs`, health check — `/api/health`. WebApp передаёт Telegram `initData` в `Authorization: tma <initData>`.

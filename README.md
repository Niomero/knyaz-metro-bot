# Knyaz Metro Bot

Минимальный Telegram-бот: по команде `/start` отправляет сообщение с двумя
инлайн-кнопками — WebApp и ссылка на канал.

## Переменные окружения

| Переменная | Обязательна | Описание |
|---|---|---|
| `BOT_TOKEN` | да | Токен бота от [@BotFather](https://t.me/BotFather) |
| `WEBAPP_URL` | да | HTTPS-адрес Telegram WebApp |
| `CHANNEL_URL` | да | Ссылка на Telegram-канал |
| `WEBHOOK_URL` | нет | Внешний URL сервиса. На Render подставляется автоматически из `RENDER_EXTERNAL_URL` |

## Режимы работы

Бот сам выбирает режим:

- заданы `PORT` и внешний URL (так на Render) → **webhook** на пути `/webhook`,
  подлинность запросов проверяется заголовком
  `X-Telegram-Bot-Api-Secret-Token` (секрет = sha256 от `BOT_TOKEN`);
- иначе → **long polling** (локальная разработка).

Путь намеренно не содержит токен: `:` внутри пути ломается на edge-прокси
Render, такие запросы не доходят до приложения (HTTP 404).

## Локальный запуск

```bash
pip install -r requirements.txt
export BOT_TOKEN=...
export WEBAPP_URL=https://...
export CHANNEL_URL=https://t.me/...
python bot.py
```

## Деплой на Render

В репозитории есть `render.yaml` (Web Service, free-план). После создания
сервиса задайте `BOT_TOKEN`, `WEBAPP_URL` и `CHANNEL_URL`.

Замечания по free-плану: сервис засыпает после 15 минут без трафика и
просыпается на первом входящем запросе, поэтому первое сообщение после простоя
может обработаться с задержкой. Постоянно активный процесс — это Background
Worker, он требует платного плана (`type: worker`, `plan: starter`).

Кнопка WebApp работает только в личных чатах с ботом, а `WEBAPP_URL` должен быть
валидным HTTPS-адресом.

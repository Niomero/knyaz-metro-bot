# Knyaz Metro Bot

Минимальный Telegram-бот: по команде `/start` отправляет сообщение с двумя
инлайн-кнопками — WebApp и ссылка на канал.

## Переменные окружения

| Переменная | Описание |
|---|---|
| `BOT_TOKEN` | Токен бота от [@BotFather](https://t.me/BotFather) |
| `WEBAPP_URL` | HTTPS-адрес Telegram WebApp |
| `CHANNEL_URL` | Ссылка на Telegram-канал |

## Локальный запуск

```bash
pip install -r requirements.txt
export BOT_TOKEN=...
export WEBAPP_URL=https://...
export CHANNEL_URL=https://t.me/...
python bot.py
```

## Деплой на Render

Репозиторий содержит `render.yaml` (Background Worker). После создания сервиса
задайте три переменные окружения выше.

Кнопка WebApp работает только в личных чатах с ботом, а `WEBAPP_URL` должен быть
валидным HTTPS-адресом.

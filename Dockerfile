# --- frontend build ---------------------------------------------------------
FROM node:22-alpine AS frontend
WORKDIR /fe
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# --- runtime ----------------------------------------------------------------
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install -r backend/requirements.txt

COPY backend/ ./backend/
COPY bot.py ./bot.py
COPY --from=frontend /fe/dist ./frontend_dist

ENV FRONTEND_DIST=/app/frontend_dist \
    PORT=10000

EXPOSE 10000
CMD ["sh", "-c", "cd /app/backend && alembic upgrade head && cd /app && python -m uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT}"]

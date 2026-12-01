# RoomFlow

Система управления учебными кабинетами и ключами.

## Стек

- Python 3.12+, FastAPI, Aiogram 3
- PostgreSQL, SQLAlchemy 2, Alembic
- React, TypeScript, Vite
- uv для Python-зависимостей

Docker не используется.

## Структура

```text
room-flow/
├── backend/roomflow/
│   ├── api/       # HTTP API
│   ├── bot/       # Telegram-бот
│   ├── core/      # Настройки
│   └── db/        # База данных
├── backend/tests/
└── frontend/src/
```

## Backend

```bash
cd backend
uv sync
cp .env.example .env
uv run uvicorn roomflow.api.main:app --reload
```

API: http://127.0.0.1:8000/docs

Запуск бота: `uv run python -m roomflow.bot.main`

## Frontend

```bash
cd frontend
npm install
npm run dev
```

Разработка ведётся поэтапно: учреждения, кабинеты, ключи, расписание, Mini App, уведомления и отчёты.

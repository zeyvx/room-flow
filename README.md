# RoomFlow

Простая система управления учебными кабинетами, ключами и расписанием с Telegram Mini App.

## Стек
- Python 3.12+, FastAPI, Aiogram 3
- SQLite через встроенный sqlite3
- HTML, CSS и JavaScript без React, Vite, Node.js и npm
- uv для установки Python-зависимостей

Docker не используется. QR-кодов нет.

## Структура
```text
room-flow/
├── backend/roomflow/
│   ├── api.py
│   ├── auth.py
│   ├── bot.py
│   ├── config.py
│   ├── database.py
│   └── mini_app/
│       ├── index.html
│       ├── style.css
│       └── app.js
├── backend/pyproject.toml
├── data/                 # создаётся автоматически
├── .env.example
└── README.md
```

## Установка
Нужны Python 3.12+ и uv.

```bash
git clone https://github.com/zeyvx/room-flow.git
cd room-flow/backend
uv sync
```

Создай `.env` в корне проекта на основе `.env.example`:

```env
BOT_TOKEN=
ADMIN_ID=
WEB_APP_URL=http://localhost:8000
DEBUG=true
```

`BOT_TOKEN` — токен от @BotFather. `ADMIN_ID` — Telegram ID администратора. Для локальной проверки можно оставить `DEBUG=true`.

## Запуск
Из папки `backend`:

```bash
uv run uvicorn roomflow.api:app --reload
```

Открой http://127.0.0.1:8000.

Бот запускается во втором терминале:

```bash
cd backend
uv run python -m roomflow.bot
```

Возможности: кабинеты, ключи и их получение/возврат, история, расписание, сотрудники, заявки о неисправностях. База SQLite создаётся автоматически в `data/roomflow.db`.

Для реального использования Telegram Mini App нужен HTTPS-адрес. Перед внедрением настрой резервное копирование базы и проверь доступы. Не публикуй `.env`.

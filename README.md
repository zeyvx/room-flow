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

## Настройка
Создай файл `.env` в корне проекта и скопируй туда содержимое `.env.example`:

```env
BOT_TOKEN=
ADMIN_ID=1
WEB_APP_URL=http://localhost:8000
DEBUG=true
```

- `BOT_TOKEN` — токен бота от @BotFather.
- `ADMIN_ID` — твой Telegram ID. Для локального входа в браузере можно оставить значение `1`; для Telegram замени его на свой настоящий Telegram ID.
- `WEB_APP_URL` — адрес Mini App. Для опубликованного Telegram Mini App нужен HTTPS.
- `DEBUG` — оставь `true` только для локальной разработки. На сервере установи `false`.

## Запуск API и Mini App
Из папки `backend`:

```bash
uv run uvicorn roomflow.api:app --reload
```

Открой http://127.0.0.1:8000. При локальном запуске приложение использует тестовый вход. База SQLite автоматически создаётся в `data/roomflow.db`.

## Запуск Telegram-бота
Открой второй терминал:

```bash
cd backend
uv run python -m roomflow.bot
```

После `/start` бот покажет кнопку открытия RoomFlow. В @BotFather укажи тот же HTTPS URL в настройках Mini App.

## Возможности
- Кабинеты: просмотр и добавление.
- Ключи: добавление, получение и возврат.
- История операций с ключами.
- Расписание занятий с проверкой занятости кабинета.
- Сотрудники и роли.
- Заявки о неисправностях.

Это упрощённая основа для дальнейшей разработки, а не готовый публичный сервис. Перед внедрением настрой HTTPS, резервное копирование файла базы и проверь права доступа. Не публикуй `.env`.

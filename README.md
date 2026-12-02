# RoomFlow

RoomFlow — система управления кабинетами, ключами и учебным расписанием. Основной интерфейс — Telegram Mini App. Преподаватели открывают приложение из Telegram, администратор управляет данными в том же интерфейсе.

## Возможности MVP

- Авторизация через Telegram Mini Apps initData с проверкой подписи на backend.
- Роли администратора и преподавателя.
- Несколько учреждений в одной базе с изоляцией данных по institution_id.
- Кабинеты: просмотр, создание, редактирование и архивирование через API; QR-код для каждого кабинета.
- QR-коды ключей с уникальным кодом для маркировки и быстрого поиска.
- Ключи: добавление, получение, возврат, проверка доступности и история операций.
- Расписание по дням недели, кабинетам, группам и преподавателям; проверка пересечения занятий.
- Неисправности: заявки с описанием и фотографиями JPG/PNG/WEBP до 5 МБ; статусы «Новая», «В работе», «Решена».
- Сотрудники: добавление по Telegram ID и назначение роли.
- Главная панель со счётчиками.
- Telegram-бот с кнопкой открытия Mini App.
- Адаптивный интерфейс для телефона и компьютера.

## Технологии

- Python 3.12+, FastAPI, Aiogram 3
- PostgreSQL, SQLAlchemy 2 (async)
- React 19, TypeScript, Vite
- uv для Python-зависимостей

Docker не используется.

## Структура проекта

~~~~text
room-flow/
├── backend/
│   ├── roomflow/
│   │   ├── api/
│   │   │   ├── routes/app.py
│   │   │   └── main.py
│   │   ├── bot/main.py
│   │   ├── core/
│   │   │   ├── auth.py
│   │   │   └── config.py
│   │   └── db/
│   │       ├── base.py
│   │       ├── models.py
│   │       └── session.py
│   ├── tests/
│   ├── .env.example
│   └── pyproject.toml
└── frontend/
    ├── src/
    ├── .env.example
    └── package.json
~~~~

## 1. Требования

- Python 3.12 или новее.
- uv.
- Node.js 20 или новее и npm.
- PostgreSQL 15 или новее.
- Telegram-бот, созданный через @BotFather.
- HTTPS-домен для опубликованного Mini App. Telegram требует HTTPS для публичного Web App.

## 2. Создание базы данных

Создайте базу данных PostgreSQL:

~~~~sql
CREATE DATABASE roomflow;
~~~~

Убедитесь, что пользователь PostgreSQL имеет доступ к этой базе.

## 3. Запуск Backend

~~~~bash
cd backend
uv sync
~~~~

Скопируйте пример конфигурации.

Windows PowerShell:

~~~~powershell
Copy-Item .env.example .env
~~~~

Linux / macOS:

~~~~bash
cp .env.example .env
~~~~

Откройте backend/.env и настройте параметры:

| Переменная | Назначение |
|---|---|
| APP_NAME | Название приложения |
| DEBUG | Режим разработки: true или false |
| DATABASE_URL | Адрес PostgreSQL |
| BOT_TOKEN | Токен Telegram-бота |
| ADMIN_TELEGRAM_IDS | Telegram ID администраторов через запятую |
| ADMIN_INSTITUTIONS | Привязка администраторов к учреждениям |
| INSTITUTION_NAME | Название учреждения по умолчанию |
| WEB_APP_URL | Публичный URL frontend |

Пример для одного учреждения:

~~~~env
DEBUG=true
DATABASE_URL=postgresql+asyncpg://postgres:your_password@localhost:5432/roomflow
BOT_TOKEN=123456:your_bot_token
ADMIN_TELEGRAM_IDS=123456789
INSTITUTION_NAME=Колледж №1
WEB_APP_URL=https://roomflow.example.com
~~~~

Пример для нескольких учреждений на одном backend:

~~~~env
ADMIN_TELEGRAM_IDS=123456789,987654321
ADMIN_INSTITUTIONS=123456789:Колледж №1;987654321:Лицей №2
~~~~

Каждый администратор при первом входе автоматически создаёт запись своего учреждения. Данные разделяются по institution_id.

Запустите API:

~~~~bash
uv run uvicorn roomflow.api.main:app --reload
~~~~

Проверка:
- API: http://127.0.0.1:8000/health
- Swagger: http://127.0.0.1:8000/docs

Таблицы MVP создаются автоматически при первом запуске приложения.

## 4. Запуск Frontend

Откройте новый терминал:

~~~~bash
cd frontend
npm install
~~~~

Скопируйте frontend/.env.example в frontend/.env.

Windows PowerShell:

~~~~powershell
Copy-Item .env.example .env
~~~~

Linux / macOS:

~~~~bash
cp .env.example .env
~~~~

Для локального запуска в браузере оставьте VITE_DEV_USER_ID=1 и добавьте 1 в ADMIN_TELEGRAM_IDS backend-конфигурации. Этот тестовый вход работает только при DEBUG=true и не должен включаться в production.

Запустите frontend:

~~~~bash
npm run dev
~~~~

Откройте адрес Vite, обычно http://localhost:5173.

## 5. Подключение Telegram Mini App

1. Создайте бота через @BotFather и получите токен.
2. Укажите токен в BOT_TOKEN backend-файла .env.
3. Укажите Telegram ID первого администратора в ADMIN_TELEGRAM_IDS.
4. Опубликуйте frontend на HTTPS-домене.
5. Укажите URL frontend в WEB_APP_URL backend .env.
6. Укажите адрес backend в VITE_API_URL frontend .env и пересоберите frontend.
7. В @BotFather настройте Mini App / Web App для бота, используя тот же HTTPS URL.
8. Запустите бота:

~~~~bash
cd backend
uv run python -m roomflow.bot.main
~~~~

После команды /start бот покажет кнопку открытия RoomFlow. При первом входе Telegram ID из ADMIN_TELEGRAM_IDS автоматически получает права администратора. Администратор добавляет преподавателей в разделе «Сотрудники» по их Telegram ID.

Для production установите DEBUG=false, удалите тестовый VITE_DEV_USER_ID и используйте только Telegram initData. Backend проверяет подпись Telegram на каждом запросе.

## 6. Основной сценарий работы

1. Администратор открывает Mini App и получает доступ к своему учреждению.
2. Добавляет преподавателей по Telegram ID.
3. Создаёт кабинеты и регистрирует ключи.
4. Заполняет расписание, назначая преподавателей и кабинеты.
5. Преподаватель открывает бота, переходит в Mini App и получает свободный ключ.
6. После занятия преподаватель возвращает ключ. Получение и возврат записываются в историю.
7. При неисправности преподаватель создаёт заявку и прикрепляет фотографию.
8. Администратор меняет статус заявки и контролирует операции.

## API

Все рабочие методы находятся под /api. Откройте /docs для интерактивной документации.

- GET /api/me, GET /api/dashboard
- GET/POST /api/rooms, PATCH/DELETE /api/rooms/{id}
- GET/POST /api/keys
- POST /api/keys/{id}/checkout, POST /api/keys/{id}/return
- GET /api/history
- GET/POST /api/issues, PATCH /api/issues/{id}
- GET/POST /api/schedule, DELETE /api/schedule/{id}
- GET/POST /api/users

## Важные замечания

- В MVP используется Base.metadata.create_all для создания таблиц. Для дальнейшего развития схемы БД нужно добавить Alembic-миграции.
- Фото неисправностей сохраняются в папке backend/uploads при запуске из папки backend. Для production настройте резервное копирование этой папки.
- Telegram ID сотрудников нужно заранее получить у самих сотрудников.
- Сканирование QR камерой, автоматические напоминания, экспорт отчётов и отдельную веб-панель администратора можно добавить следующими итерациями. В текущем MVP QR-коды отображаются для печати/маркировки, но камера их пока не считывает.
- Перед реальным внедрением настройте резервное копирование PostgreSQL, HTTPS, ограничения доступа к серверу и хранение секретов.

## Проверки

Backend:

~~~~bash
cd backend
uv run pytest
uv run ruff check .
~~~~

Frontend:

~~~~bash
cd frontend
npm run build
~~~~

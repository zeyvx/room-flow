import sqlite3
from datetime import datetime, timezone
from roomflow.config import DB_PATH


def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def init_db():
    with connect() as db:
        db.execute("PRAGMA foreign_keys = OFF")
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY,
            telegram_id INTEGER UNIQUE,
            name TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'teacher',
            username TEXT UNIQUE,
            password_hash TEXT,
            active INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS rooms (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            floor TEXT DEFAULT '',
            description TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS keys (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            room_id INTEGER NOT NULL REFERENCES rooms(id),
            holder_id INTEGER REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS key_events (
            id INTEGER PRIMARY KEY,
            key_id INTEGER NOT NULL REFERENCES keys(id),
            user_id INTEGER NOT NULL REFERENCES users(id),
            action TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS key_requests (
            id INTEGER PRIMARY KEY,
            key_id INTEGER NOT NULL REFERENCES keys(id),
            user_id INTEGER NOT NULL REFERENCES users(id),
            status TEXT NOT NULL DEFAULT 'pending',
            requested_at TEXT NOT NULL,
            handled_by INTEGER REFERENCES users(id),
            handled_at TEXT DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS idx_key_requests_status ON key_requests(status);

        CREATE TABLE IF NOT EXISTS key_transfers (
            id INTEGER PRIMARY KEY,
            key_id INTEGER NOT NULL REFERENCES keys(id),
            from_user_id INTEGER NOT NULL REFERENCES users(id),
            to_user_id INTEGER NOT NULL REFERENCES users(id),
            status TEXT NOT NULL DEFAULT 'pending',
            created_at TEXT NOT NULL,
            confirmed_at TEXT DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS idx_key_transfers_recipient ON key_transfers(to_user_id,status);

        CREATE TABLE IF NOT EXISTS schedule (
            id INTEGER PRIMARY KEY,
            room_id INTEGER NOT NULL REFERENCES rooms(id),
            teacher_id INTEGER NOT NULL REFERENCES users(id),
            subject TEXT NOT NULL,
            group_name TEXT DEFAULT '',
            weekday INTEGER NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS issues (
            id INTEGER PRIMARY KEY,
            room_id INTEGER NOT NULL REFERENCES rooms(id),
            user_id INTEGER NOT NULL REFERENCES users(id),
            title TEXT NOT NULL,
            description TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'new',
            created_at TEXT NOT NULL
        );
        """)

        room_columns = {row["name"] for row in db.execute("PRAGMA table_info(rooms)")}
        if "active" not in room_columns:
            db.execute("ALTER TABLE rooms ADD COLUMN active INTEGER NOT NULL DEFAULT 1")

        key_columns = {row["name"] for row in db.execute("PRAGMA table_info(keys)")}
        if "active" not in key_columns:
            db.execute("ALTER TABLE keys ADD COLUMN active INTEGER NOT NULL DEFAULT 1")

        columns = {row["name"] for row in db.execute("PRAGMA table_info(users)")}
        if "username" not in columns or "active" not in columns:
            db.executescript("""
            CREATE TABLE users_new (
                id INTEGER PRIMARY KEY,
                telegram_id INTEGER UNIQUE,
                name TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'teacher',
                username TEXT UNIQUE,
                password_hash TEXT,
                active INTEGER NOT NULL DEFAULT 1
            );
            INSERT INTO users_new (id, telegram_id, name, role)
            SELECT id, telegram_id, name, role FROM users;
            DROP TABLE users;
            ALTER TABLE users_new RENAME TO users;
            """)

        db.executescript("""
        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            expires_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
        """)
        db.execute("PRAGMA foreign_keys = ON")
        db.commit()


def add_event(db, key_id, user_id, action):
    created_at = datetime.now(timezone.utc).isoformat(timespec="minutes")
    db.execute(
        "INSERT INTO key_events (key_id,user_id,action,created_at) VALUES (?,?,?,?)",
        (key_id, user_id, action, created_at),
    )

import sqlite3
from datetime import datetime
from roomflow.config import DB_PATH


def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def init_db():
    with connect() as db:
        db.executescript('''
        CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, telegram_id INTEGER UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'teacher');
        CREATE TABLE IF NOT EXISTS rooms (id INTEGER PRIMARY KEY, name TEXT NOT NULL, floor TEXT DEFAULT '', description TEXT DEFAULT '');
        CREATE TABLE IF NOT EXISTS keys (id INTEGER PRIMARY KEY, name TEXT NOT NULL, room_id INTEGER NOT NULL REFERENCES rooms(id), holder_id INTEGER REFERENCES users(id));
        CREATE TABLE IF NOT EXISTS key_events (id INTEGER PRIMARY KEY, key_id INTEGER NOT NULL REFERENCES keys(id), user_id INTEGER NOT NULL REFERENCES users(id), action TEXT NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS schedule (id INTEGER PRIMARY KEY, room_id INTEGER NOT NULL REFERENCES rooms(id), teacher_id INTEGER NOT NULL REFERENCES users(id), subject TEXT NOT NULL, group_name TEXT DEFAULT '', weekday INTEGER NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS issues (id INTEGER PRIMARY KEY, room_id INTEGER NOT NULL REFERENCES rooms(id), user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, description TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL);
        ''')
        db.commit()


def add_event(db, key_id, user_id, action):
    db.execute("INSERT INTO key_events (key_id,user_id,action,created_at) VALUES (?,?,?,?)", (key_id,user_id,action,datetime.now().isoformat(timespec='minutes')))

import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from roomflow.auth import check_password, create_session, current_user, hash_password, public_user
from roomflow.config import ADMIN_ID
from roomflow.database import add_event, connect, init_db


@asynccontextmanager
async def lifespan(app):
    init_db()
    if ADMIN_ID:
        with connect() as db:
            db.execute(
                "INSERT OR IGNORE INTO users (telegram_id,name,role,active) VALUES (?,?,?,1)",
                (ADMIN_ID, "Администратор", "admin"),
            )
            db.commit()
    yield


app = FastAPI(title="RoomFlow", version="1.1.0", lifespan=lifespan)


class LoginData(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=8, max_length=128)


class RoomData(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    floor: str = ""
    description: str = ""


class KeyData(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    room_id: int


class KeyAssignData(BaseModel):
    user_id: int


class KeyTransferData(BaseModel):
    user_id: int


class UserData(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=8, max_length=128)
    role: str = "teacher"


class UserUpdate(BaseModel):
    active: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)


class LessonData(BaseModel):
    room_id: int
    teacher_id: int
    subject: str = Field(min_length=1, max_length=120)
    group_name: str = ""
    weekday: int = Field(ge=0, le=6)
    start_time: str
    end_time: str


class IssueData(BaseModel):
    room_id: int
    title: str = Field(min_length=1, max_length=120)
    description: str = ""


def admin(user):
    if user["role"] != "admin":
        raise HTTPException(403, "Недостаточно прав")


@app.post("/api/login")
def login(data: LoginData):
    username = data.username.strip().lower()
    with connect() as db:
        user = db.execute(
            "SELECT * FROM users WHERE username=? AND active=1",
            (username,),
        ).fetchone()
    if not user or not user["password_hash"] or not check_password(data.password, user["password_hash"]):
        raise HTTPException(401, "Неверный логин или пароль")
    return {"token": create_session(user["id"]), "user": public_user(user)}


@app.post("/api/logout")
def logout(user=Depends(current_user), authorization: str = Header(default="")):
    import hashlib
    if authorization.startswith("Bearer "):
        token_hash = hashlib.sha256(authorization[7:].strip().encode()).hexdigest()
        with connect() as db:
            db.execute("DELETE FROM sessions WHERE token_hash=?", (token_hash,))
            db.commit()
    return {"status": "ok"}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/me")
def me(user=Depends(current_user)):
    return public_user(user)


@app.get("/api/dashboard")
def dashboard(user=Depends(current_user)):
    with connect() as db:
        return {
            "rooms": db.execute("SELECT COUNT(*) FROM rooms WHERE active=1").fetchone()[0],
            "keys": db.execute("SELECT COUNT(*) FROM keys WHERE active=1").fetchone()[0],
            "free_keys": db.execute("SELECT COUNT(*) FROM keys WHERE active=1 AND holder_id IS NULL").fetchone()[0],
            "teachers": db.execute("SELECT COUNT(*) FROM users WHERE active=1 AND role='teacher'").fetchone()[0],
            "issues": db.execute("SELECT COUNT(*) FROM issues WHERE status='new'").fetchone()[0],
        }


@app.get("/api/rooms")
def rooms(user=Depends(current_user)):
    with connect() as db:
        return [dict(row) for row in db.execute(
            "SELECT rooms.*,COUNT(keys.id) keys_count FROM rooms LEFT JOIN keys ON keys.room_id=rooms.id AND keys.active=1 WHERE rooms.active=1 GROUP BY rooms.id ORDER BY rooms.name"
        )]


@app.post("/api/rooms")
def add_room(data: RoomData, user=Depends(current_user)):
    admin(user)
    with connect() as db:
        cur = db.execute(
            "INSERT INTO rooms(name,floor,description) VALUES(?,?,?)",
            (data.name, data.floor, data.description),
        )
        db.commit()
        return {"id": cur.lastrowid}


@app.patch("/api/rooms/{room_id}")
def update_room(room_id: int, data: RoomData, user=Depends(current_user)):
    admin(user)
    with connect() as db:
        result = db.execute(
            "UPDATE rooms SET name=?,floor=?,description=? WHERE id=? AND active=1",
            (data.name, data.floor, data.description, room_id),
        )
        if result.rowcount == 0:
            raise HTTPException(404, "Кабинет не найден")
        db.commit()
    return {"status": "ok"}


@app.delete("/api/rooms/{room_id}")
def delete_room(room_id: int, user=Depends(current_user)):
    admin(user)
    with connect() as db:
        room = db.execute("SELECT id FROM rooms WHERE id=? AND active=1", (room_id,)).fetchone()
        if not room:
            raise HTTPException(404, "Кабинет не найден или уже убран из списка")
        held = db.execute(
            "SELECT COUNT(*) FROM keys WHERE room_id=? AND active=1 AND holder_id IS NOT NULL",
            (room_id,),
        ).fetchone()[0]
        if held:
            raise HTTPException(409, "Нельзя убрать кабинет: сначала верните все выданные ключи")
        db.execute("UPDATE key_requests SET status='rejected',handled_by=?,handled_at=datetime('now') WHERE status='pending' AND key_id IN (SELECT id FROM keys WHERE room_id=?)", (user["id"], room_id))
        db.execute("UPDATE keys SET active=0 WHERE room_id=?", (room_id,))
        db.execute("UPDATE rooms SET active=0 WHERE id=?", (room_id,))
        db.commit()
    return {"status": "archived", "message": "Кабинет убран из активного списка. История сохранена."}


@app.get("/api/keys")
def keys(user=Depends(current_user)):
    with connect() as db:
        return [dict(row) for row in db.execute(
            "SELECT keys.*,rooms.name room_name,users.name holder_name FROM keys JOIN rooms ON rooms.id=keys.room_id LEFT JOIN users ON users.id=keys.holder_id WHERE keys.active=1 AND rooms.active=1 ORDER BY rooms.name,keys.name"
        )]


@app.post("/api/keys")
def add_key(data: KeyData, user=Depends(current_user)):
    admin(user)
    with connect() as db:
        room = db.execute("SELECT id FROM rooms WHERE id=? AND active=1", (data.room_id,)).fetchone()
        if not room:
            raise HTTPException(400, "Выберите действующий кабинет")
        cur = db.execute("INSERT INTO keys(name,room_id) VALUES(?,?)", (data.name, data.room_id))
        db.commit()
        return {"id": cur.lastrowid}


@app.patch("/api/keys/{key_id}")
def update_key(key_id: int, data: KeyData, user=Depends(current_user)):
    admin(user)
    with connect() as db:
        result = db.execute(
            "UPDATE keys SET name=?,room_id=? WHERE id=? AND active=1",
            (data.name, data.room_id, key_id),
        )
        if result.rowcount == 0:
            raise HTTPException(404, "Ключ не найден")
        db.commit()
    return {"status": "ok"}


@app.delete("/api/keys/{key_id}")
def delete_key(key_id: int, user=Depends(current_user)):
    admin(user)
    with connect() as db:
        key = db.execute("SELECT holder_id FROM keys WHERE id=? AND active=1", (key_id,)).fetchone()
        if not key:
            raise HTTPException(404, "Ключ не найден или уже убран из списка")
        if key["holder_id"] is not None:
            raise HTTPException(409, "Сначала верните ключ сотруднику, затем уберите его")
        db.execute("UPDATE key_requests SET status='rejected',handled_by=?,handled_at=datetime('now') WHERE key_id=? AND status='pending'", (user["id"], key_id))
        db.execute("UPDATE keys SET active=0 WHERE id=?", (key_id,))
        db.commit()
    return {"status": "archived", "message": "Ключ убран из активного списка. История выдач сохранена."}


@app.post("/api/keys/{key_id}/request")
def request_key(key_id: int, user=Depends(current_user)):
    with connect() as db:
        key = db.execute("SELECT keys.holder_id FROM keys JOIN rooms ON rooms.id=keys.room_id WHERE keys.id=? AND keys.active=1 AND rooms.active=1", (key_id,)).fetchone()
        if not key:
            raise HTTPException(404, "Ключ не найден")
        if key["holder_id"] is not None:
            raise HTTPException(409, "Этот ключ уже находится у сотрудника")
        pending = db.execute(
            "SELECT id FROM key_requests WHERE key_id=? AND user_id=? AND status='pending'",
            (key_id, user["id"]),
        ).fetchone()
        if pending:
            raise HTTPException(409, "Вы уже отправили запрос на этот ключ")
        db.execute(
            "INSERT INTO key_requests(key_id,user_id,status,requested_at) VALUES(?,?,'pending',datetime('now'))",
            (key_id, user["id"]),
        )
        db.commit()
    return {"status": "pending"}


@app.get("/api/my-key-requests")
def my_key_requests(user=Depends(current_user)):
    with connect() as db:
        return [dict(row) for row in db.execute(
            """SELECT key_requests.*,keys.name key_name,rooms.name room_name
            FROM key_requests JOIN keys ON keys.id=key_requests.key_id
            JOIN rooms ON rooms.id=keys.room_id
            WHERE key_requests.user_id=? AND key_requests.status='pending' AND keys.active=1 AND rooms.active=1
            ORDER BY key_requests.id DESC""",
            (user["id"],),
        )]


@app.get("/api/key-requests")
def key_requests(user=Depends(current_user)):
    admin(user)
    with connect() as db:
        return [dict(row) for row in db.execute(
            """SELECT key_requests.*,keys.name key_name,rooms.name room_name,
            users.name user_name FROM key_requests
            JOIN keys ON keys.id=key_requests.key_id
            JOIN rooms ON rooms.id=keys.room_id
            JOIN users ON users.id=key_requests.user_id
            WHERE key_requests.status='pending' AND keys.active=1 AND rooms.active=1
            ORDER BY key_requests.id"""
        )]


@app.patch("/api/key-requests/{request_id}")
def review_key_request(request_id: int, status: str, user=Depends(current_user)):
    admin(user)
    if status not in ("approved", "rejected"):
        raise HTTPException(400, "Неизвестное действие")
    with connect() as db:
        request = db.execute(
            "SELECT * FROM key_requests WHERE id=? AND status='pending'",
            (request_id,),
        ).fetchone()
        if not request:
            raise HTTPException(404, "Запрос уже обработан или не найден")
        if status == "approved":
            key = db.execute(
                "SELECT holder_id FROM keys WHERE id=?",
                (request["key_id"],),
            ).fetchone()
            if not key or key["holder_id"] is not None:
                raise HTTPException(409, "Ключ уже выдан другому сотруднику")
            db.execute(
                "UPDATE keys SET holder_id=? WHERE id=?",
                (request["user_id"], request["key_id"]),
            )
            add_event(db, request["key_id"], request["user_id"], "checkout")
        db.execute(
            "UPDATE key_requests SET status=?,handled_by=?,handled_at=datetime('now') WHERE id=?",
            (status, user["id"], request_id),
        )
        db.commit()
    return {"status": status}


@app.post("/api/keys/{key_id}/assign")
def assign_key(key_id: int, data: KeyAssignData, user=Depends(current_user)):
    admin(user)
    with connect() as db:
        key = db.execute("SELECT holder_id FROM keys WHERE id=? AND active=1", (key_id,)).fetchone()
        employee = db.execute("SELECT id FROM users WHERE id=? AND active=1 AND role='teacher'", (data.user_id,)).fetchone()
        if not key:
            raise HTTPException(404, "Ключ не найден")
        if not employee:
            raise HTTPException(400, "Выберите активного сотрудника")
        if key["holder_id"] is not None:
            raise HTTPException(409, "Ключ уже находится у сотрудника")
        db.execute("UPDATE keys SET holder_id=? WHERE id=?", (data.user_id, key_id))
        add_event(db, key_id, data.user_id, "checkout")
        db.commit()
    return {"status": "assigned"}


@app.post("/api/keys/{key_id}/transfer")
def transfer_key(key_id: int, data: KeyTransferData, user=Depends(current_user)):
    with connect() as db:
        key = db.execute("SELECT holder_id FROM keys WHERE id=? AND active=1", (key_id,)).fetchone()
        recipient = db.execute("SELECT id FROM users WHERE id=? AND active=1 AND role='teacher'", (data.user_id,)).fetchone()
        if not key:
            raise HTTPException(404, "Ключ не найден")
        if key["holder_id"] != user["id"]:
            raise HTTPException(403, "Передать ключ может только его текущий держатель")
        if not recipient or data.user_id == user["id"]:
            raise HTTPException(400, "Выберите другого активного сотрудника")
        pending = db.execute("SELECT id FROM key_transfers WHERE key_id=? AND status='pending'", (key_id,)).fetchone()
        if pending:
            raise HTTPException(409, "Для этого ключа уже ожидается подтверждение передачи")
        db.execute(
            "INSERT INTO key_transfers(key_id,from_user_id,to_user_id,status,created_at) VALUES(?,?,?,'pending',datetime('now'))",
            (key_id, user["id"], data.user_id),
        )
        db.commit()
    return {"status": "pending"}


@app.get("/api/key-transfers/incoming")
def incoming_key_transfers(user=Depends(current_user)):
    with connect() as db:
        return [dict(row) for row in db.execute(
            """SELECT key_transfers.*,keys.name key_name,rooms.name room_name,
            sender.name sender_name FROM key_transfers
            JOIN keys ON keys.id=key_transfers.key_id
            JOIN rooms ON rooms.id=keys.room_id
            JOIN users sender ON sender.id=key_transfers.from_user_id
            WHERE key_transfers.to_user_id=? AND key_transfers.status='pending'
            AND keys.active=1 AND rooms.active=1 ORDER BY key_transfers.id DESC""",
            (user["id"],),
        )]


@app.get("/api/key-transfers/outgoing")
def outgoing_key_transfers(user=Depends(current_user)):
    with connect() as db:
        return [dict(row) for row in db.execute(
            """SELECT key_transfers.*,keys.name key_name,rooms.name room_name,
            recipient.name recipient_name FROM key_transfers
            JOIN keys ON keys.id=key_transfers.key_id
            JOIN rooms ON rooms.id=keys.room_id
            JOIN users recipient ON recipient.id=key_transfers.to_user_id
            WHERE key_transfers.from_user_id=? AND key_transfers.status='pending'
            ORDER BY key_transfers.id DESC""",
            (user["id"],),
        )]


@app.post("/api/key-transfers/{transfer_id}/confirm")
def confirm_key_transfer(transfer_id: int, user=Depends(current_user)):
    with connect() as db:
        transfer = db.execute(
            "SELECT * FROM key_transfers WHERE id=? AND to_user_id=? AND status='pending'",
            (transfer_id, user["id"]),
        ).fetchone()
        if not transfer:
            raise HTTPException(404, "Передача не найдена или уже подтверждена")
        key = db.execute("SELECT holder_id FROM keys WHERE id=? AND active=1", (transfer["key_id"],)).fetchone()
        if not key or key["holder_id"] != transfer["from_user_id"]:
            raise HTTPException(409, "Текущий держатель ключа изменился. Обновите список ключей.")
        db.execute("UPDATE keys SET holder_id=? WHERE id=?", (user["id"], transfer["key_id"]))
        db.execute("UPDATE key_transfers SET status='confirmed',confirmed_at=datetime('now') WHERE id=?", (transfer_id,))
        add_event(db, transfer["key_id"], user["id"], "transfer")
        db.commit()
    return {"status": "confirmed"}


@app.post("/api/keys/{key_id}/checkout")
def checkout(key_id: int, user=Depends(current_user)):
    admin(user)
    with connect() as db:
        key = db.execute("SELECT * FROM keys WHERE id=?", (key_id,)).fetchone()
        if not key:
            raise HTTPException(404, "Ключ не найден")
        if key["holder_id"] is not None:
            raise HTTPException(409, "Ключ уже выдан")
        db.execute("UPDATE keys SET holder_id=? WHERE id=?", (user["id"], key_id))
        add_event(db, key_id, user["id"], "checkout")
        db.commit()
    return {"status": "ok"}


@app.post("/api/keys/{key_id}/return")
def return_key(key_id: int, user=Depends(current_user)):
    with connect() as db:
        key = db.execute("SELECT * FROM keys WHERE id=?", (key_id,)).fetchone()
        if not key:
            raise HTTPException(404, "Ключ не найден")
        if key["holder_id"] is None:
            raise HTTPException(409, "Ключ уже свободен")
        if key["holder_id"] != user["id"] and user["role"] != "admin":
            raise HTTPException(403, "Вернуть ключ может получивший его пользователь или администратор")
        db.execute("UPDATE keys SET holder_id=NULL WHERE id=?", (key_id,))
        add_event(db, key_id, user["id"], "return")
        db.commit()
    return {"status": "ok"}


@app.get("/api/history")
def history(user=Depends(current_user)):
    with connect() as db:
        return [dict(row) for row in db.execute(
            "SELECT key_events.*,keys.name key_name,rooms.name room_name,users.name user_name FROM key_events JOIN keys ON keys.id=key_events.key_id JOIN rooms ON rooms.id=keys.room_id JOIN users ON users.id=key_events.user_id ORDER BY key_events.id DESC LIMIT 100"
        )]


@app.get("/api/colleagues")
def colleagues(user=Depends(current_user)):
    with connect() as db:
        return [dict(row) for row in db.execute(
            "SELECT id,name FROM users WHERE active=1 AND role='teacher' ORDER BY name"
        )]


@app.get("/api/users")
def users(user=Depends(current_user)):
    admin(user)
    with connect() as db:
        return [dict(row) for row in db.execute(
            "SELECT id,telegram_id,name,role,username,active FROM users ORDER BY name"
        )]


@app.post("/api/users")
def add_user(data: UserData, user=Depends(current_user)):
    admin(user)
    username = data.username.strip().lower()
    if not re.fullmatch(r"[a-z0-9_.-]{3,32}", username):
        raise HTTPException(400, "Логин: латинские буквы, цифры, точка, дефис или подчёркивание")
    if data.role not in ("admin", "teacher"):
        raise HTTPException(400, "Неизвестная роль")
    with connect() as db:
        try:
            cur = db.execute(
                "INSERT INTO users (name,role,username,password_hash,active) VALUES (?,?,?,?,1)",
                (data.name.strip(), data.role, username, hash_password(data.password)),
            )
            db.commit()
        except Exception as error:
            raise HTTPException(409, "Такой логин уже существует") from error
        return {"id": cur.lastrowid}


@app.patch("/api/users/{user_id}")
def update_user(user_id: int, data: UserUpdate, user=Depends(current_user)):
    admin(user)
    if user_id == user["id"] and data.active is False:
        raise HTTPException(400, "Нельзя отключить собственную учётную запись")
    with connect() as db:
        target = db.execute("SELECT id FROM users WHERE id=?", (user_id,)).fetchone()
        if not target:
            raise HTTPException(404, "Пользователь не найден")
        if data.active is not None:
            db.execute("UPDATE users SET active=? WHERE id=?", (int(data.active), user_id))
            if not data.active:
                db.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))
        if data.password:
            db.execute("UPDATE users SET password_hash=? WHERE id=?", (hash_password(data.password), user_id))
            db.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))
        db.commit()
    return {"status": "ok"}


@app.get("/api/schedule")
def schedule(user=Depends(current_user)):
    with connect() as db:
        return [dict(row) for row in db.execute(
            "SELECT schedule.*,rooms.name room_name,users.name teacher_name FROM schedule JOIN rooms ON rooms.id=schedule.room_id JOIN users ON users.id=schedule.teacher_id WHERE rooms.active=1 ORDER BY weekday,start_time"
        )]


@app.post("/api/schedule")
def add_lesson(data: LessonData, user=Depends(current_user)):
    admin(user)
    if data.start_time >= data.end_time:
        raise HTTPException(400, "Время окончания должно быть позже начала")
    with connect() as db:
        room = db.execute("SELECT id FROM rooms WHERE id=? AND active=1", (data.room_id,)).fetchone()
        if not room:
            raise HTTPException(400, "Выберите действующий кабинет")
        overlap = db.execute(
            "SELECT id FROM schedule WHERE room_id=? AND weekday=? AND start_time<? AND end_time>?",
            (data.room_id, data.weekday, data.end_time, data.start_time),
        ).fetchone()
        if overlap:
            raise HTTPException(409, "В это время кабинет уже занят")
        teacher_overlap = db.execute(
            "SELECT id FROM schedule WHERE teacher_id=? AND weekday=? AND start_time<? AND end_time>?",
            (data.teacher_id, data.weekday, data.end_time, data.start_time),
        ).fetchone()
        if teacher_overlap:
            raise HTTPException(409, "У этого преподавателя уже есть занятие в это время")
        teacher = db.execute(
            "SELECT id FROM users WHERE id=? AND active=1 AND role='teacher'",
            (data.teacher_id,),
        ).fetchone()
        if not teacher:
            raise HTTPException(400, "Выберите активного пользователя с ролью преподавателя")
        cur = db.execute(
            "INSERT INTO schedule(room_id,teacher_id,subject,group_name,weekday,start_time,end_time) VALUES(?,?,?,?,?,?,?)",
            (data.room_id, data.teacher_id, data.subject, data.group_name, data.weekday, data.start_time, data.end_time),
        )
        db.commit()
        return {"id": cur.lastrowid}


@app.delete("/api/schedule/{lesson_id}")
def delete_lesson(lesson_id: int, user=Depends(current_user)):
    admin(user)
    with connect() as db:
        db.execute("DELETE FROM schedule WHERE id=?", (lesson_id,))
        db.commit()
    return {"status": "ok"}


@app.get("/api/issues")
def issues(user=Depends(current_user)):
    with connect() as db:
        return [dict(row) for row in db.execute(
            "SELECT issues.*,rooms.name room_name,users.name user_name FROM issues JOIN rooms ON rooms.id=issues.room_id JOIN users ON users.id=issues.user_id ORDER BY issues.id DESC"
        )]


@app.post("/api/issues")
def add_issue(data: IssueData, user=Depends(current_user)):
    with connect() as db:
        cur = db.execute(
            "INSERT INTO issues(room_id,user_id,title,description,created_at) VALUES(?,?,?,?,datetime('now'))",
            (data.room_id, user["id"], data.title, data.description),
        )
        db.commit()
        return {"id": cur.lastrowid}


@app.patch("/api/issues/{issue_id}")
def set_issue(issue_id: int, status: str, user=Depends(current_user)):
    admin(user)
    if status not in ("new", "in_progress", "done"):
        raise HTTPException(400, "Неизвестный статус")
    with connect() as db:
        db.execute("UPDATE issues SET status=? WHERE id=?", (status, issue_id))
        db.commit()
    return {"status": "ok"}


APP_DIR = Path(__file__).resolve().parent / "mini_app"
app.mount("/", StaticFiles(directory=APP_DIR, html=True), name="mini_app")

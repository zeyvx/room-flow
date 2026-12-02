import hashlib
import hmac
import json
import secrets
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qsl

from fastapi import Header, HTTPException, Request
from roomflow.config import ADMIN_ID, BOT_TOKEN, DEBUG
from roomflow.database import connect


def verify(init_data):
    if not BOT_TOKEN or not init_data:
        return None
    values = dict(parse_qsl(init_data, keep_blank_values=True))
    received = values.pop("hash", "")
    check = "\n".join(f"{key}={value}" for key, value in sorted(values.items()))
    secret = hmac.new(b"WebAppData", BOT_TOKEN.encode(), hashlib.sha256).digest()
    expected = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    if not received or not hmac.compare_digest(expected, received):
        return None
    try:
        if time.time() - int(values.get("auth_date", "0")) > 86400:
            return None
        return json.loads(values["user"])
    except (KeyError, ValueError, TypeError):
        return None


def hash_password(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 310000)
    return salt.hex() + "$" + digest.hex()


def check_password(password, stored):
    try:
        salt_hex, digest_hex = stored.split("$", 1)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), 310000)
        return hmac.compare_digest(digest.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


def public_user(user):
    return {
        "id": user["id"],
        "name": user["name"],
        "role": user["role"],
        "username": user["username"],
    }


def create_session(user_id):
    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    expires = (datetime.now(timezone.utc) + timedelta(days=7)).isoformat()
    with connect() as db:
        db.execute(
            "INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)",
            (token_hash, user_id, expires),
        )
        db.commit()
    return token


def current_user(
    request: Request,
    authorization: str = Header(default=""),
    x_telegram_init_data: str = Header(default=""),
    x_dev_user_id: str = Header(default=""),
):
    if authorization.startswith("Bearer "):
        token = authorization[7:].strip()
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        now = datetime.now(timezone.utc).isoformat()
        with connect() as db:
            user = db.execute(
                """SELECT users.* FROM sessions
                JOIN users ON users.id=sessions.user_id
                WHERE sessions.token_hash=? AND sessions.expires_at>? AND users.active=1""",
                (token_hash, now),
            ).fetchone()
        if not user:
            raise HTTPException(401, "Сессия истекла. Войдите снова.")
        return dict(user)

    data = verify(x_telegram_init_data)
    if data:
        telegram_id = int(data["id"])
        if telegram_id != ADMIN_ID:
            raise HTTPException(401, "Войдите по логину и паролю")
        name = data.get("first_name", "Администратор")
    elif (
        DEBUG
        and request.url.hostname in ("localhost", "127.0.0.1")
        and x_dev_user_id == str(ADMIN_ID)
        and ADMIN_ID
    ):
        telegram_id = ADMIN_ID
        name = "Локальный администратор"
    else:
        raise HTTPException(401, "Войдите по логину и паролю")

    with connect() as db:
        user = db.execute(
            "SELECT * FROM users WHERE telegram_id=? AND active=1",
            (telegram_id,),
        ).fetchone()
        if not user and telegram_id == ADMIN_ID:
            db.execute(
                "INSERT OR IGNORE INTO users (telegram_id,name,role,active) VALUES (?,?,?,1)",
                (telegram_id, name, "admin"),
            )
            db.commit()
            user = db.execute(
                "SELECT * FROM users WHERE telegram_id=? AND active=1",
                (telegram_id,),
            ).fetchone()
        if not user:
            raise HTTPException(403, "Доступ не предоставлен администратором")
        return dict(user)

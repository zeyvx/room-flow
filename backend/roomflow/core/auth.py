import hashlib
import hmac
import json
import time
from urllib.parse import parse_qsl

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from roomflow.core.config import get_admin_ids, get_admin_institutions, settings
from roomflow.db.models import Institution, User


def verify_telegram_data(init_data: str) -> dict:
    values = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = values.pop("hash", "")
    if not received_hash or not settings.bot_token:
        raise HTTPException(status_code=401, detail="Telegram authentication is not configured")

    check_string = "\n".join(f"{key}={value}" for key, value in sorted(values.items()))
    secret = hmac.new(b"WebAppData", settings.bot_token.encode(), hashlib.sha256).digest()
    expected_hash = hmac.new(secret, check_string.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_hash, received_hash):
        raise HTTPException(status_code=401, detail="Invalid Telegram signature")

    auth_date = int(values.get("auth_date", "0"))
    if time.time() - auth_date > 86400 or auth_date > time.time() + 60:
        raise HTTPException(status_code=401, detail="Telegram session expired")

    try:
        return json.loads(values["user"])
    except (KeyError, ValueError):
        raise HTTPException(status_code=401, detail="Telegram user data is missing")


async def get_current_user(db: AsyncSession, init_data: str | None, dev_user_id: str | None = None) -> User:
    if settings.debug and dev_user_id and dev_user_id.isdigit():
        telegram_id = int(dev_user_id)
        name = "Локальный пользователь"
    else:
        if not init_data:
            raise HTTPException(status_code=401, detail="Open RoomFlow from Telegram")
        telegram_user = verify_telegram_data(init_data)
        telegram_id = int(telegram_user["id"])
        name = " ".join(
            part for part in [telegram_user.get("first_name"), telegram_user.get("last_name")] if part
        ) or telegram_user.get("username", "Пользователь")

    user = await db.scalar(select(User).where(User.telegram_id == telegram_id, User.active.is_(True)))
    if user:
        return user

    if telegram_id not in get_admin_ids():
        raise HTTPException(status_code=403, detail="Your Telegram account is not added to RoomFlow")

    institution_name = get_admin_institutions().get(telegram_id, settings.institution_name)
    institution = await db.scalar(select(Institution).where(Institution.name == institution_name))
    if not institution:
        institution = Institution(name=institution_name)
        db.add(institution)
        await db.flush()

    user = User(telegram_id=telegram_id, name=name, role="admin", institution_id=institution.id)
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user

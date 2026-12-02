from collections.abc import AsyncGenerator

from fastapi import Depends, Header
from sqlalchemy.ext.asyncio import AsyncSession

from roomflow.core.auth import get_current_user
from roomflow.db.models import User
from roomflow.db.session import session_maker


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with session_maker() as db:
        yield db


async def get_user(
    db: AsyncSession = Depends(get_db),
    init_data: str | None = Header(default=None, alias="X-Telegram-Init-Data"),
    dev_user_id: str | None = Header(default=None, alias="X-Dev-User-Id"),
) -> User:
    return await get_current_user(db, init_data, dev_user_id)

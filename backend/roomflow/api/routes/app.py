import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from roomflow.api.deps import get_db, get_user
from roomflow.db.models import Institution, Issue, Key, KeyEvent, Room, Schedule, User


router = APIRouter()
UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)


class RoomData(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    floor: str = ""
    description: str = ""


class KeyData(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    code: str = Field(min_length=1, max_length=50)
    room_id: int


class UserData(BaseModel):
    telegram_id: int
    name: str = Field(min_length=1, max_length=200)
    role: str = "teacher"


class IssueStatus(BaseModel):
    status: str


class KeyNote(BaseModel):
    note: str = ""


class ScheduleData(BaseModel):
    room_id: int
    teacher_id: int
    subject: str = Field(min_length=1, max_length=150)
    group_name: str = ""
    weekday: int = Field(ge=0, le=6)
    start_time: str
    end_time: str


def admin_only(user: User):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")


async def get_room(db: AsyncSession, room_id: int, institution_id: int) -> Room:
    room = await db.scalar(
        select(Room).where(Room.id == room_id, Room.institution_id == institution_id, Room.active.is_(True))
    )
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return room


@router.get("/me")
async def me(user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    institution = await db.get(Institution, user.institution_id)
    return {"id": user.id, "telegram_id": user.telegram_id, "name": user.name,
            "role": user.role, "institution": institution.name if institution else ""}


@router.get("/dashboard")
async def dashboard(user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    scope = user.institution_id
    rooms = await db.scalar(select(func.count(Room.id)).where(Room.institution_id == scope, Room.active.is_(True)))
    keys = await db.scalar(select(func.count(Key.id)).join(Room).where(Room.institution_id == scope, Room.active.is_(True)))
    busy = await db.scalar(select(func.count(Key.id)).join(Room).where(
        Room.institution_id == scope, Room.active.is_(True), Key.available.is_(False)))
    issues = await db.scalar(select(func.count(Issue.id)).join(Room, Issue.room_id == Room.id).where(
        Room.institution_id == scope, Issue.status == "new"))
    return {"rooms": rooms or 0, "keys": keys or 0, "busy_keys": busy or 0, "new_issues": issues or 0}


@router.get("/rooms")
async def rooms(user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    result = await db.scalars(select(Room).options(selectinload(Room.keys)).where(
        Room.institution_id == user.institution_id, Room.active.is_(True)).order_by(Room.name))
    return [{"id": room.id, "name": room.name, "floor": room.floor,
             "description": room.description, "keys_count": len(room.keys)} for room in result.all()]


@router.post("/rooms")
async def add_room(data: RoomData, user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    admin_only(user)
    room = Room(**data.model_dump(), institution_id=user.institution_id)
    db.add(room)
    await db.commit()
    await db.refresh(room)
    return {"id": room.id, "name": room.name, "floor": room.floor, "description": room.description}


@router.patch("/rooms/{room_id}")
async def edit_room(room_id: int, data: RoomData, user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    admin_only(user)
    room = await get_room(db, room_id, user.institution_id)
    for field, value in data.model_dump().items():
        setattr(room, field, value)
    await db.commit()
    return {"ok": True}


@router.delete("/rooms/{room_id}")
async def delete_room(room_id: int, user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    admin_only(user)
    room = await get_room(db, room_id, user.institution_id)
    room.active = False
    await db.commit()
    return {"ok": True}


@router.get("/keys")
async def keys(user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Key, Room, User).join(Room).outerjoin(User, Key.holder_id == User.id).where(
        Room.institution_id == user.institution_id, Room.active.is_(True)).order_by(Room.name, Key.name))
    return [{"id": key.id, "name": key.name, "code": key.code, "room_id": room.id,
             "room_name": room.name, "available": key.available, "holder": holder.name if holder else None}
            for key, room, holder in result.all()]


@router.post("/keys")
async def add_key(data: KeyData, user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    admin_only(user)
    await get_room(db, data.room_id, user.institution_id)
    if await db.scalar(select(Key).where(Key.code == data.code)):
        raise HTTPException(status_code=409, detail="Key code already exists")
    key = Key(**data.model_dump())
    db.add(key)
    await db.commit()
    await db.refresh(key)
    return {"id": key.id, "name": key.name, "code": key.code}


@router.post("/keys/{key_id}/checkout")
async def checkout(key_id: int, data: KeyNote, user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    key = await db.scalar(select(Key).join(Room).where(
        Key.id == key_id, Room.institution_id == user.institution_id, Room.active.is_(True)).with_for_update())
    if not key:
        raise HTTPException(status_code=404, detail="Key not found")
    if not key.available:
        raise HTTPException(status_code=409, detail="Key is already checked out")
    key.available, key.holder_id = False, user.id
    db.add(KeyEvent(key_id=key.id, user_id=user.id, action="checkout", note=data.note))
    await db.commit()
    return {"ok": True}


@router.post("/keys/{key_id}/return")
async def return_key(key_id: int, data: KeyNote, user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    key = await db.scalar(select(Key).join(Room).where(
        Key.id == key_id, Room.institution_id == user.institution_id, Room.active.is_(True)).with_for_update())
    if not key:
        raise HTTPException(status_code=404, detail="Key not found")
    if key.available:
        raise HTTPException(status_code=409, detail="Key is already available")
    if key.holder_id != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the holder or an admin can return this key")
    key.available, key.holder_id = True, None
    db.add(KeyEvent(key_id=key.id, user_id=user.id, action="return", note=data.note))
    await db.commit()
    return {"ok": True}


@router.get("/history")
async def history(user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(KeyEvent, Key, Room, User).join(Key).join(Room, Key.room_id == Room.id)
        .join(User, KeyEvent.user_id == User.id).where(Room.institution_id == user.institution_id)
        .order_by(KeyEvent.created_at.desc()).limit(100))
    return [{"id": event.id, "action": event.action, "key": key.name, "code": key.code,
             "room": room.name, "user": actor.name, "note": event.note,
             "created_at": event.created_at.isoformat() if event.created_at else None}
            for event, key, room, actor in result.all()]


@router.get("/issues")
async def issues(user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Issue, Room, User).join(Room).join(User, Issue.user_id == User.id)
        .where(Room.institution_id == user.institution_id).order_by(Issue.created_at.desc()).limit(100))
    return [{"id": issue.id, "title": issue.title, "description": issue.description,
             "photo": issue.photo, "status": issue.status, "room": room.name, "room_id": room.id,
             "author": author.name, "created_at": issue.created_at.isoformat() if issue.created_at else None}
            for issue, room, author in result.all()]


@router.post("/issues")
async def add_issue(room_id: int = Form(...), title: str = Form(...), description: str = Form(""),
    photo: UploadFile | None = File(default=None), user: User = Depends(get_user),
    db: AsyncSession = Depends(get_db)):
    await get_room(db, room_id, user.institution_id)
    photo_path = None
    if photo and photo.filename:
        if photo.content_type not in {"image/jpeg", "image/png", "image/webp"}:
            raise HTTPException(status_code=400, detail="Only JPG, PNG and WEBP images are allowed")
        content = await photo.read()
        if len(content) > 5 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="Photo must be 5 MB or smaller")
        extension = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}[photo.content_type]
        filename = f"{uuid.uuid4().hex}{extension}"
        (UPLOAD_DIR / filename).write_bytes(content)
        photo_path = f"/uploads/{filename}"
    issue = Issue(room_id=room_id, user_id=user.id, title=title[:200],
                  description=description, photo=photo_path)
    db.add(issue)
    await db.commit()
    await db.refresh(issue)
    return {"id": issue.id, "ok": True}


@router.patch("/issues/{issue_id}")
async def update_issue(issue_id: int, data: IssueStatus, user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    admin_only(user)
    issue = await db.scalar(select(Issue).join(Room).where(
        Issue.id == issue_id, Room.institution_id == user.institution_id))
    if not issue:
        raise HTTPException(status_code=404, detail="Issue not found")
    if data.status not in {"new", "in_progress", "done"}:
        raise HTTPException(status_code=400, detail="Invalid status")
    issue.status = data.status
    await db.commit()
    return {"ok": True}


@router.get("/users")
async def users(user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    admin_only(user)
    result = await db.scalars(select(User).where(
        User.institution_id == user.institution_id, User.active.is_(True)).order_by(User.name))
    return [{"id": item.id, "telegram_id": item.telegram_id, "name": item.name, "role": item.role}
            for item in result.all()]


@router.post("/users")
async def add_user(data: UserData, user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    admin_only(user)
    if data.role not in {"admin", "teacher"}:
        raise HTTPException(status_code=400, detail="Invalid role")
    if await db.scalar(select(User).where(User.telegram_id == data.telegram_id)):
        raise HTTPException(status_code=409, detail="This Telegram ID is already registered")
    new_user = User(telegram_id=data.telegram_id, name=data.name, role=data.role,
                    institution_id=user.institution_id)
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)
    return {"id": new_user.id, "ok": True}


@router.get("/schedule")
async def schedule(user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Schedule, Room, User).join(Room).join(User, Schedule.teacher_id == User.id)
        .where(Room.institution_id == user.institution_id, Room.active.is_(True))
        .order_by(Schedule.weekday, Schedule.start_time))
    return [{"id": item.id, "room": room.name, "room_id": room.id, "teacher": teacher.name,
             "teacher_id": teacher.id, "subject": item.subject, "group_name": item.group_name,
             "weekday": item.weekday, "start_time": item.start_time.strftime("%H:%M"),
             "end_time": item.end_time.strftime("%H:%M")}
            for item, room, teacher in result.all()]


@router.post("/schedule")
async def add_schedule(data: ScheduleData, user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    admin_only(user)
    await get_room(db, data.room_id, user.institution_id)
    teacher = await db.scalar(select(User).where(
        User.id == data.teacher_id, User.institution_id == user.institution_id, User.active.is_(True)))
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    from datetime import time
    try:
        start = time.fromisoformat(data.start_time)
        end = time.fromisoformat(data.end_time)
    except ValueError:
        raise HTTPException(status_code=400, detail="Time must use HH:MM format")
    if end <= start:
        raise HTTPException(status_code=400, detail="End time must be later than start time")
    clash = await db.scalar(select(Schedule).where(
        Schedule.room_id == data.room_id, Schedule.weekday == data.weekday,
        Schedule.start_time < end, Schedule.end_time > start))
    if clash:
        raise HTTPException(status_code=409, detail="This room already has a lesson at that time")
    item = Schedule(room_id=data.room_id, teacher_id=data.teacher_id, subject=data.subject,
                    group_name=data.group_name, weekday=data.weekday, start_time=start, end_time=end)
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return {"id": item.id, "ok": True}


@router.delete("/schedule/{item_id}")
async def delete_schedule(item_id: int, user: User = Depends(get_user), db: AsyncSession = Depends(get_db)):
    admin_only(user)
    item = await db.scalar(select(Schedule).join(Room).where(
        Schedule.id == item_id, Room.institution_id == user.institution_id))
    if not item:
        raise HTTPException(status_code=404, detail="Schedule item not found")
    await db.delete(item)
    await db.commit()
    return {"ok": True}

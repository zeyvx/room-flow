from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import Depends, FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from roomflow.auth import current_user
from roomflow.config import ADMIN_ID
from roomflow.database import add_event, connect, init_db

@asynccontextmanager
async def lifespan(app):
    init_db()
    if ADMIN_ID:
        with connect() as db:
            db.execute("INSERT OR IGNORE INTO users (telegram_id,name,role) VALUES (?,?,?)", (ADMIN_ID,'Администратор','admin'))
            db.commit()
    yield

app = FastAPI(title='RoomFlow', version='1.0.0', lifespan=lifespan)
class RoomData(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    floor: str = ''
    description: str = ''
class KeyData(BaseModel):
    name: str
    room_id: int
class UserData(BaseModel):
    telegram_id: int
    name: str
    role: str = 'teacher'
class LessonData(BaseModel):
    room_id: int
    teacher_id: int
    subject: str
    group_name: str = ''
    weekday: int = Field(ge=0, le=6)
    start_time: str
    end_time: str
class IssueData(BaseModel):
    room_id: int
    title: str
    description: str = ''
def admin(user):
    if user['role'] != 'admin':
        raise HTTPException(403, 'Недостаточно прав')

@app.get('/health')
def health(): return {'status':'ok'}
@app.get('/api/me')
def me(user=Depends(current_user)): return user
@app.get('/api/dashboard')
def dashboard(user=Depends(current_user)):
    with connect() as db:
        return {'rooms':db.execute('SELECT COUNT(*) FROM rooms').fetchone()[0], 'keys':db.execute('SELECT COUNT(*) FROM keys').fetchone()[0], 'free_keys':db.execute('SELECT COUNT(*) FROM keys WHERE holder_id IS NULL').fetchone()[0], 'teachers':db.execute('SELECT COUNT(*) FROM users').fetchone()[0], 'issues':db.execute("SELECT COUNT(*) FROM issues WHERE status='new'").fetchone()[0]}
@app.get('/api/rooms')
def rooms(user=Depends(current_user)):
    with connect() as db: return [dict(r) for r in db.execute('SELECT rooms.*,COUNT(keys.id) keys_count FROM rooms LEFT JOIN keys ON keys.room_id=rooms.id GROUP BY rooms.id ORDER BY rooms.name')]
@app.post('/api/rooms')
def add_room(data:RoomData,user=Depends(current_user)):
    admin(user)
    with connect() as db:
        cur=db.execute('INSERT INTO rooms(name,floor,description) VALUES(?,?,?)',(data.name,data.floor,data.description)); db.commit(); return {'id':cur.lastrowid}
@app.get('/api/keys')
def keys(user=Depends(current_user)):
    with connect() as db: return [dict(r) for r in db.execute('SELECT keys.*,rooms.name room_name,users.name holder_name FROM keys JOIN rooms ON rooms.id=keys.room_id LEFT JOIN users ON users.id=keys.holder_id ORDER BY rooms.name,keys.name')]
@app.post('/api/keys')
def add_key(data:KeyData,user=Depends(current_user)):
    admin(user)
    with connect() as db:
        cur=db.execute('INSERT INTO keys(name,room_id) VALUES(?,?)',(data.name,data.room_id)); db.commit(); return {'id':cur.lastrowid}
@app.post('/api/keys/{key_id}/checkout')
def checkout(key_id:int,user=Depends(current_user)):
    with connect() as db:
        key=db.execute('SELECT * FROM keys WHERE id=?',(key_id,)).fetchone()
        if not key: raise HTTPException(404,'Ключ не найден')
        if key['holder_id'] is not None: raise HTTPException(409,'Ключ уже выдан')
        db.execute('UPDATE keys SET holder_id=? WHERE id=?',(user['id'],key_id)); add_event(db,key_id,user['id'],'checkout'); db.commit()
    return {'status':'ok'}
@app.post('/api/keys/{key_id}/return')
def return_key(key_id:int,user=Depends(current_user)):
    with connect() as db:
        key=db.execute('SELECT * FROM keys WHERE id=?',(key_id,)).fetchone()
        if not key: raise HTTPException(404,'Ключ не найден')
        if key['holder_id'] is None: raise HTTPException(409,'Ключ уже свободен')
        if key['holder_id'] != user['id'] and user['role'] != 'admin': raise HTTPException(403,'Вернуть ключ может получивший его преподаватель или администратор')
        db.execute('UPDATE keys SET holder_id=NULL WHERE id=?',(key_id,)); add_event(db,key_id,user['id'],'return'); db.commit()
    return {'status':'ok'}
@app.get('/api/history')
def history(user=Depends(current_user)):
    with connect() as db: return [dict(r) for r in db.execute('SELECT key_events.*,keys.name key_name,rooms.name room_name,users.name user_name FROM key_events JOIN keys ON keys.id=key_events.key_id JOIN rooms ON rooms.id=keys.room_id JOIN users ON users.id=key_events.user_id ORDER BY key_events.id DESC LIMIT 100')]
@app.get('/api/users')
def users(user=Depends(current_user)):
    admin(user)
    with connect() as db: return [dict(r) for r in db.execute('SELECT id,telegram_id,name,role FROM users ORDER BY name')]
@app.post('/api/users')
def add_user(data:UserData,user=Depends(current_user)):
    admin(user)
    if data.role not in ('admin','teacher'): raise HTTPException(400,'Неизвестная роль')
    with connect() as db:
        try: cur=db.execute('INSERT INTO users(telegram_id,name,role) VALUES(?,?,?)',(data.telegram_id,data.name,data.role)); db.commit()
        except Exception as error: raise HTTPException(409,'Этот Telegram ID уже зарегистрирован') from error
        return {'id':cur.lastrowid}
@app.get('/api/schedule')
def schedule(user=Depends(current_user)):
    with connect() as db: return [dict(r) for r in db.execute('SELECT schedule.*,rooms.name room_name,users.name teacher_name FROM schedule JOIN rooms ON rooms.id=schedule.room_id JOIN users ON users.id=schedule.teacher_id ORDER BY weekday,start_time')]
@app.post('/api/schedule')
def add_lesson(data:LessonData,user=Depends(current_user)):
    admin(user)
    if data.start_time >= data.end_time: raise HTTPException(400,'Время окончания должно быть позже начала')
    with connect() as db:
        overlap=db.execute('SELECT id FROM schedule WHERE room_id=? AND weekday=? AND start_time<? AND end_time>?',(data.room_id,data.weekday,data.end_time,data.start_time)).fetchone()
        if overlap: raise HTTPException(409,'В это время кабинет уже занят')
        cur=db.execute('INSERT INTO schedule(room_id,teacher_id,subject,group_name,weekday,start_time,end_time) VALUES(?,?,?,?,?,?,?)',(data.room_id,data.teacher_id,data.subject,data.group_name,data.weekday,data.start_time,data.end_time)); db.commit(); return {'id':cur.lastrowid}
@app.delete('/api/schedule/{lesson_id}')
def delete_lesson(lesson_id:int,user=Depends(current_user)):
    admin(user)
    with connect() as db: db.execute('DELETE FROM schedule WHERE id=?',(lesson_id,)); db.commit()
    return {'status':'ok'}
@app.get('/api/issues')
def issues(user=Depends(current_user)):
    with connect() as db: return [dict(r) for r in db.execute('SELECT issues.*,rooms.name room_name,users.name user_name FROM issues JOIN rooms ON rooms.id=issues.room_id JOIN users ON users.id=issues.user_id ORDER BY issues.id DESC')]
@app.post('/api/issues')
def add_issue(data:IssueData,user=Depends(current_user)):
    with connect() as db:
        cur=db.execute("INSERT INTO issues(room_id,user_id,title,description,created_at) VALUES(?,?,?,?,datetime('now'))",(data.room_id,user['id'],data.title,data.description)); db.commit(); return {'id':cur.lastrowid}
@app.patch('/api/issues/{issue_id}')
def set_issue(issue_id:int,status:str,user=Depends(current_user)):
    admin(user)
    if status not in ('new','in_progress','done'): raise HTTPException(400,'Неизвестный статус')
    with connect() as db: db.execute('UPDATE issues SET status=? WHERE id=?',(status,issue_id)); db.commit()
    return {'status':'ok'}
APP_DIR=Path(__file__).resolve().parent/'mini_app'
app.mount('/',StaticFiles(directory=APP_DIR,html=True),name='mini_app')

import hashlib
import hmac
import json
import time
from urllib.parse import parse_qsl
from fastapi import Header, HTTPException
from roomflow.config import ADMIN_ID, BOT_TOKEN, DEBUG
from roomflow.database import connect


def verify(init_data):
    if not BOT_TOKEN or not init_data:
        return None
    values = dict(parse_qsl(init_data, keep_blank_values=True))
    received = values.pop('hash', '')
    check = '\n'.join(f'{k}={v}' for k,v in sorted(values.items()))
    secret = hmac.new(b'WebAppData', BOT_TOKEN.encode(), hashlib.sha256).digest()
    expected = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    if not received or not hmac.compare_digest(expected, received):
        return None
    if time.time() - int(values.get('auth_date', '0')) > 86400:
        return None
    try:
        return json.loads(values['user'])
    except (KeyError, ValueError):
        return None


def current_user(x_telegram_init_data: str = Header(default=''), x_dev_user_id: str = Header(default='')):
    data = verify(x_telegram_init_data)
    if data:
        telegram_id = int(data['id'])
        name = data.get('first_name', 'Преподаватель')
    elif DEBUG and x_dev_user_id.isdigit():
        telegram_id = int(x_dev_user_id)
        name = 'Локальный пользователь'
    else:
        raise HTTPException(401, 'Откройте приложение через Telegram')
    with connect() as db:
        user = db.execute('SELECT * FROM users WHERE telegram_id=?', (telegram_id,)).fetchone()
        if not user:
            if telegram_id != ADMIN_ID:
                raise HTTPException(403, 'Вас ещё не добавил администратор')
            db.execute('INSERT INTO users (telegram_id,name,role) VALUES (?,?,?)', (telegram_id,name,'admin'))
            db.commit()
            user = db.execute('SELECT * FROM users WHERE telegram_id=?', (telegram_id,)).fetchone()
        return dict(user)

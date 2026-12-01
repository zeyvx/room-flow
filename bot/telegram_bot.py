#!/usr/bin/env python3
"""
RoomFlow Python Telegram Bot Service.
Handles 100% of Telegram Bot API communication, long-polling / webhook updates,
bot commands (/start, /keys, /rooms, /help), push notifications, and
Telegram Mini App initData HMAC-SHA256 verification.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import signal
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any


BOT_TOKEN_PATTERN = re.compile(r"^\d+:[A-Za-z0-9_-]{20,}$")


class TelegramBotRunner:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.runtime_token: str | None = None
        self.bot_username: str | None = None
        self.bot_name: str | None = None
        self.mode: str = "inactive"
        self.last_error: str | None = None
        self.origin_hint: str | None = None

        self.poll_offset: int = 0
        self._stop_event = threading.Event()
        self._poll_thread: threading.Thread | None = None

        self.webhook_secret: str = (
            os.environ.get("TELEGRAM_WEBHOOK_SECRET", "").strip()
            or secrets.token_hex(24)
        )
        self.express_url: str = os.environ.get(
            "EXPRESS_INTERNAL_URL", "http://127.0.0.1:3000"
        ).rstrip("/")
        self.internal_secret: str = os.environ.get("BOT_INTERNAL_SECRET", "")

    def _get_active_token(self) -> tuple[str | None, str]:
        env_token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
        if env_token:
            return env_token, "env"
        if self.runtime_token:
            return self.runtime_token, "runtime"
        return None, "none"

    def get_mini_app_url(self, origin_hint: str | None = None) -> str:
        app_url = os.environ.get("APP_URL", "").strip()
        hint = (origin_hint or "").strip() or (self.origin_hint or "").strip()
        port = os.environ.get("PORT", "3000")
        raw_base = app_url or hint or f"http://localhost:{port}"
        clean_base = raw_base.rstrip("/")
        return f"{clean_base}/?surface=miniapp"

    def get_status(self, origin_hint: str | None = None) -> dict[str, Any]:
        with self._lock:
            if origin_hint:
                self.origin_hint = origin_hint
            token, source = self._get_active_token()
            return {
                "configured": bool(token),
                "connected": bool(token and self.bot_username),
                "botUsername": self.bot_username,
                "botName": self.bot_name,
                "mode": self.mode,
                "miniAppUrl": self.get_mini_app_url(origin_hint),
                "source": source,
                "lastError": self.last_error,
            }

    def verify_webhook_secret(self, header_value: str | None) -> bool:
        if not header_value:
            return False
        return hmac.compare_digest(
            header_value.encode("utf-8"),
            self.webhook_secret.encode("utf-8"),
        )

    def _call_telegram(
        self,
        method: str,
        body: dict[str, Any] | None = None,
        token_override: str | None = None,
        timeout: int = 20,
    ) -> Any:
        with self._lock:
            token = token_override or self._get_active_token()[0]
        if not token:
            raise RuntimeError("TELEGRAM_TOKEN_MISSING")

        url = f"https://api.telegram.org/bot{token}/{method}"
        payload = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"Content-Type": "application/json"} if payload is not None else {}
        req = urllib.request.Request(
            url,
            data=payload,
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8")
                data = json.loads(raw)
        except urllib.error.HTTPError as err:
            err_body = err.read().decode("utf-8", errors="replace")
            try:
                parsed = json.loads(err_body)
                desc = parsed.get("description") or f"Telegram API HTTP {err.code}"
            except Exception:
                desc = f"Telegram API HTTP {err.code}"
            raise RuntimeError(desc) from err
        except urllib.error.URLError as err:
            raise RuntimeError(f"Ошибка сети Telegram API: {err.reason}") from err

        if not data.get("ok") or "result" not in data:
            raise RuntimeError(data.get("description") or "Telegram API error")
        return data["result"]

    def _call_express(self, path: str, payload: dict[str, Any]) -> dict[str, Any] | None:
        url = f"{self.express_url}{path}"
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "X-Internal-Secret": self.internal_secret,
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception:
            return None

    def initialize_on_boot(self) -> None:
        token, _ = self._get_active_token()
        if not token:
            return
        try:
            self._connect_and_start()
        except Exception as exc:
            with self._lock:
                self.last_error = str(exc) or "Ошибка подключения к Telegram Bot API"
                self.mode = "inactive"

    def set_runtime_token(
        self, token: str, origin_hint: str | None = None
    ) -> dict[str, Any]:
        clean = token.strip()
        if not BOT_TOKEN_PATTERN.match(clean):
            raise ValueError(
                "Некорректный формат токена Telegram-бота (ожидается формат 123456:ABC...)"
            )
        self.stop_polling()
        with self._lock:
            self.runtime_token = clean
            self.bot_username = None
            self.bot_name = None
            self.last_error = None
            if origin_hint:
                self.origin_hint = origin_hint
        try:
            self._connect_and_start(origin_hint)
            return self.get_status(origin_hint)
        except Exception as exc:
            with self._lock:
                self.runtime_token = None
                self.mode = "inactive"
                self.last_error = str(exc) or "Не удалось подключить бота"
            raise

    def disconnect_runtime(self, origin_hint: str | None = None) -> dict[str, Any]:
        self.stop_polling()
        with self._lock:
            self.runtime_token = None
            if not os.environ.get("TELEGRAM_BOT_TOKEN", "").strip():
                self.bot_username = None
                self.bot_name = None
                self.mode = "inactive"
                self.last_error = None
        return self.get_status(origin_hint)

    def _connect_and_start(self, origin_hint: str | None = None) -> None:
        me = self._call_telegram("getMe")
        username = me.get("username")
        first_name = me.get("first_name")

        with self._lock:
            self.bot_username = f"@{username}" if username else f"id:{me.get('id')}"
            self.bot_name = first_name or "RoomFlow Bot"
            self.last_error = None
            if origin_hint:
                self.origin_hint = origin_hint

        self._call_telegram(
            "setMyCommands",
            {
                "commands": [
                    {
                        "command": "start",
                        "description": "Открыть RoomFlow Mini App и статус профиля",
                    },
                    {
                        "command": "keys",
                        "description": "Мои ключи на руках и активные выдачи",
                    },
                    {
                        "command": "rooms",
                        "description": "Сводка по аудиториям корпуса",
                    },
                    {
                        "command": "help",
                        "description": "Справка по командам бота",
                    },
                ]
            },
        )

        mini_app_url = self.get_mini_app_url(origin_hint)
        if mini_app_url.startswith("https://"):
            self._call_telegram(
                "setChatMenuButton",
                {
                    "menu_button": {
                        "type": "web_app",
                        "text": "RoomFlow",
                        "web_app": {"url": mini_app_url},
                    }
                },
            )

        use_webhook = (
            os.environ.get("TELEGRAM_USE_WEBHOOK", "").lower() == "true"
            and mini_app_url.startswith("https://")
        )

        if use_webhook:
            base = mini_app_url.split("/?")[0]
            self._call_telegram(
                "setWebhook",
                {
                    "url": f"{base}/api/telegram/webhook",
                    "secret_token": self.webhook_secret,
                },
            )
            with self._lock:
                self.mode = "webhook"
            self.stop_polling()
        else:
            self._call_telegram("deleteWebhook", {"drop_pending_updates": False})
            with self._lock:
                self.mode = "polling"
            self._start_polling(origin_hint)

    def stop_polling(self) -> None:
        self._stop_event.set()
        thread = self._poll_thread
        if thread and thread.is_alive() and thread is not threading.current_thread():
            thread.join(timeout=1.5)
        self._poll_thread = None

    def _start_polling(self, origin_hint: str | None = None) -> None:
        self.stop_polling()
        self._stop_event.clear()

        def poll_loop() -> None:
            while not self._stop_event.is_set():
                token, _ = self._get_active_token()
                if not token:
                    break
                try:
                    updates = self._call_telegram(
                        "getUpdates",
                        {
                            "offset": self.poll_offset,
                            "timeout": 15,
                            "allowed_updates": ["message"],
                        },
                        token_override=token,
                        timeout=25,
                    )
                    for upd in updates:
                        upd_id = int(upd.get("update_id", 0))
                        if upd_id >= self.poll_offset:
                            self.poll_offset = upd_id + 1
                        self.handle_update(upd, origin_hint)
                except Exception as exc:
                    if not self._stop_event.is_set():
                        with self._lock:
                            self.last_error = str(exc) or "Ошибка polling Telegram API"
                self._stop_event.wait(1.0)

        t = threading.Thread(target=poll_loop, name="telegram-polling", daemon=True)
        self._poll_thread = t
        t.start()

    def _build_mini_app_keyboard(
        self, origin_hint: str | None = None
    ) -> dict[str, Any] | None:
        url = self.get_mini_app_url(origin_hint)
        if not url.startswith("https://"):
            return None
        return {
            "inline_keyboard": [
                [
                    {
                        "text": "Открыть RoomFlow Mini App",
                        "web_app": {"url": url},
                    }
                ]
            ]
        }

    def send_message(
        self, chat_id: int, text: str, origin_hint: str | None = None
    ) -> None:
        token, _ = self._get_active_token()
        if not token:
            return
        body: dict[str, Any] = {
            "chat_id": chat_id,
            "text": text,
        }
        markup = self._build_mini_app_keyboard(origin_hint)
        if markup:
            body["reply_markup"] = markup
        self._call_telegram("sendMessage", body, token_override=token)

    def handle_update(
        self, update: dict[str, Any], origin_hint: str | None = None
    ) -> None:
        msg = update.get("message")
        if not isinstance(msg, dict):
            return
        chat = msg.get("chat")
        text = msg.get("text")
        if not isinstance(chat, dict) or not isinstance(text, str):
            return

        chat_id = chat.get("id")
        if not isinstance(chat_id, int):
            return
        from_user = msg.get("from") if isinstance(msg.get("from"), dict) else {}
        username = from_user.get("username") if isinstance(from_user.get("username"), str) else None

        first_word = text.strip().split()[0].lower() if text.strip() else "/help"
        command = first_word.split("@")[0]

        resolved = self._call_express(
            "/api/internal/telegram/resolve-user",
            {"chatId": chat_id, "username": username},
        )
        linked_user = resolved.get("user") if isinstance(resolved, dict) else None

        if command == "/start":
            if linked_user:
                summary_res = self._call_express(
                    "/api/internal/telegram/summary",
                    {"userId": linked_user["id"]},
                )
                summary = summary_res if isinstance(summary_res, dict) else {}
                my_keys = summary.get("myKeys", [])
                free_rooms = summary.get("freeRooms", [])
                rooms = summary.get("rooms", [])
                lines = [
                    "RoomFlow · Учебный диспетчер",
                    f"Профиль: {linked_user.get('fullName', '')}",
                    f"Статус привязки: подтверждён ({linked_user.get('telegramHandle', '')})",
                    f"Ключей на руках: {len(my_keys)}",
                    f"Свободно аудиторий: {len(free_rooms)} из {len(rooms)}",
                    "",
                    "Нажмите кнопку ниже, чтобы открыть Mini App для работы с ключами, расписанием и заявками АХЧ.",
                ]
                self.send_message(chat_id, "\n".join(lines), origin_hint)
            else:
                handle_hint = f"@{username}" if username else f"ID {chat_id}"
                lines = [
                    "RoomFlow · Telegram Mini App",
                    f"Ваш аккаунт ({handle_hint}) ещё не привязан к профилю сотрудника.",
                    "",
                    "Чтобы войти:",
                    "1. Откройте Mini App кнопкой ниже и авторизуйтесь по служебному email и паролю — профиль привяжется автоматически.",
                    f"2. Либо укажите {handle_hint} в карточке сотрудника в разделе «Корпуса и доступ».",
                ]
                self.send_message(chat_id, "\n".join(lines), origin_hint)
            return

        if command == "/keys":
            if not linked_user:
                self.send_message(
                    chat_id,
                    "Аккаунт не привязан. Откройте Mini App или выполните /start для привязки профиля.",
                    origin_hint,
                )
                return
            summary_res = self._call_express(
                "/api/internal/telegram/summary",
                {"userId": linked_user["id"]},
            )
            summary = summary_res if isinstance(summary_res, dict) else {}
            my_keys = summary.get("myKeys", [])
            keys = summary.get("keys", [])
            rooms = summary.get("rooms", [])
            room_by_id = {r["id"]: r for r in rooms if isinstance(r, dict) and "id" in r}
            if not my_keys:
                busy_count = sum(1 for k in keys if k.get("status") != "available")
                self.send_message(
                    chat_id,
                    f"У вас сейчас нет ключей на руках. Всего в корпусе занято ключей: {busy_count}.",
                    origin_hint,
                )
            else:
                key_lines = []
                for k in my_keys:
                    rm = room_by_id.get(k.get("roomId"))
                    suffix = f" (Ауд. {rm['number']} — {rm['name']})" if rm else ""
                    key_lines.append(f"• {k.get('code', '')}{suffix}")
                self.send_message(
                    chat_id,
                    "\n".join([f"Ключи на руках ({len(my_keys)}):", *key_lines]),
                    origin_hint,
                )
            return

        if command == "/rooms":
            if not linked_user:
                self.send_message(
                    chat_id,
                    "Аккаунт не привязан. Выполните /start или откройте Mini App.",
                    origin_hint,
                )
                return
            summary_res = self._call_express(
                "/api/internal/telegram/summary",
                {"userId": linked_user["id"]},
            )
            summary = summary_res if isinstance(summary_res, dict) else {}
            rooms = summary.get("rooms", [])
            free_rooms = summary.get("freeRooms", [])
            maint = sum(1 for r in rooms if r.get("status") == "maintenance")
            self.send_message(
                chat_id,
                "\n".join(
                    [
                        "Сводка по аудиториям:",
                        f"• Всего: {len(rooms)}",
                        f"• Свободно сейчас: {len(free_rooms)}",
                        f"• На обслуживании (АХЧ): {maint}",
                    ]
                ),
                origin_hint,
            )
            return

        self.send_message(
            chat_id,
            "\n".join(
                [
                    "Команды бота RoomFlow:",
                    "/start — открыть Mini App и статус профиля",
                    "/keys — мои ключи на руках",
                    "/rooms — сводка по аудиториям",
                    "/help — справка",
                ]
            ),
            origin_hint,
        )

    def verify_web_app_init_data(self, init_data: str) -> dict[str, Any] | None:
        token, _ = self._get_active_token()
        if not token or not init_data:
            return None

        pairs_raw = urllib.parse.parse_qsl(init_data, keep_blank_values=True)
        params: dict[str, str] = {}
        for k, v in pairs_raw:
            params[k] = v

        provided_hash = params.get("hash", "")
        auth_date_str = params.get("auth_date", "")
        if not re.fullmatch(r"[a-f0-9]{64}", provided_hash, re.IGNORECASE) or not auth_date_str:
            return None

        try:
            auth_date = int(auth_date_str)
        except ValueError:
            return None

        if abs(int(time.time()) - auth_date) > 86400:
            return None

        check_lines = sorted(
            f"{k}={v}" for k, v in pairs_raw if k != "hash"
        )
        data_check_string = "\n".join(check_lines)

        secret_key = hmac.new(
            b"WebAppData", token.encode("utf-8"), hashlib.sha256
        ).digest()
        calculated_hash = hmac.new(
            secret_key, data_check_string.encode("utf-8"), hashlib.sha256
        ).hexdigest()

        if not hmac.compare_digest(provided_hash.lower(), calculated_hash.lower()):
            return None

        user_raw = params.get("user")
        if not user_raw:
            return None
        try:
            parsed = json.loads(user_raw)
        except Exception:
            return None
        if not isinstance(parsed, dict) or not isinstance(parsed.get("id"), int):
            return None
        return parsed


BOT_RUNNER = TelegramBotRunner()


class BotControlHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        # Suppress noisy HTTP access logs; errors still go to stderr
        return

    def _send_json(self, status_code: int, payload: dict[str, Any]) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _check_internal_secret(self) -> bool:
        expected = BOT_RUNNER.internal_secret
        if not expected:
            return True
        provided = self.headers.get("X-Internal-Secret", "")
        return hmac.compare_digest(
            provided.encode("utf-8"),
            expected.encode("utf-8"),
        )

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(min(length, 2 * 1024 * 1024))
        try:
            parsed = json.loads(raw.decode("utf-8"))
            return parsed if isinstance(parsed, dict) else {}
        except Exception:
            return {}

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/health":
            self._send_json(200, {"ok": True, "runtime": "python"})
            return

        if not self._check_internal_secret():
            self._send_json(403, {"error": "Forbidden"})
            return

        if parsed.path == "/status":
            qs = urllib.parse.parse_qs(parsed.query)
            origin_hint = qs.get("originHint", [None])[0]
            self._send_json(200, BOT_RUNNER.get_status(origin_hint))
            return

        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        if not self._check_internal_secret():
            self._send_json(403, {"error": "Forbidden"})
            return

        parsed = urllib.parse.urlparse(self.path)
        body = self._read_json_body()

        if parsed.path == "/configure":
            token = body.get("token")
            origin_hint = body.get("originHint")
            if not isinstance(token, str) or not token.strip():
                self._send_json(400, {"error": "Укажите токен Telegram-бота от @BotFather"})
                return
            try:
                status = BOT_RUNNER.set_runtime_token(
                    token, origin_hint if isinstance(origin_hint, str) else None
                )
                self._send_json(200, status)
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        if parsed.path == "/disconnect":
            origin_hint = body.get("originHint")
            status = BOT_RUNNER.disconnect_runtime(
                origin_hint if isinstance(origin_hint, str) else None
            )
            self._send_json(200, status)
            return

        if parsed.path == "/verify-init-data":
            init_data = body.get("initData")
            user = (
                BOT_RUNNER.verify_web_app_init_data(init_data)
                if isinstance(init_data, str)
                else None
            )
            self._send_json(200, {"valid": bool(user), "user": user})
            return

        if parsed.path == "/notify":
            chat_id = body.get("chatId")
            text = body.get("text")
            origin_hint = body.get("originHint")
            if isinstance(chat_id, int) and isinstance(text, str) and text:
                try:
                    BOT_RUNNER.send_message(
                        chat_id,
                        text,
                        origin_hint if isinstance(origin_hint, str) else None,
                    )
                except Exception:
                    pass
            self._send_json(200, {"ok": True})
            return

        if parsed.path == "/webhook-update":
            secret_header = body.get("secretHeader")
            if not BOT_RUNNER.verify_webhook_secret(
                secret_header if isinstance(secret_header, str) else None
            ):
                self._send_json(403, {"error": "Invalid webhook secret"})
                return
            update = body.get("update")
            origin_hint = body.get("originHint")
            if isinstance(update, dict):
                try:
                    BOT_RUNNER.handle_update(
                        update,
                        origin_hint if isinstance(origin_hint, str) else None,
                    )
                except Exception:
                    pass
            self._send_json(200, {"ok": True})
            return

        self._send_json(404, {"error": "Not found"})


def main() -> None:
    bot_port = int(os.environ.get("BOT_PORT", "8787"))
    server = ThreadingHTTPServer(("127.0.0.1", bot_port), BotControlHandler)

    def shutdown_handler(_signum: int, _frame: Any) -> None:
        BOT_RUNNER.stop_polling()
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, shutdown_handler)
    signal.signal(signal.SIGINT, shutdown_handler)

    boot_thread = threading.Thread(
        target=BOT_RUNNER.initialize_on_boot,
        name="telegram-boot",
        daemon=True,
    )
    boot_thread.start()

    print(f"RoomFlow Python Telegram Bot service listening on 127.0.0.1:{bot_port}", flush=True)
    try:
        server.serve_forever()
    finally:
        BOT_RUNNER.stop_polling()
        server.server_close()


if __name__ == "__main__":
    main()

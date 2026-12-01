from __future__ import annotations

import hmac
import threading
from typing import Any

from bot.app.config import BOT_TOKEN_PATTERN, BotConfig
from bot.app.express_bridge import ExpressBridge
from bot.app.telegram_api import TelegramApiClient
from bot.app.webapp_auth import verify_web_app_init_data
from bot.handlers.keyboards import build_mini_app_keyboard
from bot.handlers.router import UpdateRouter

BOT_COMMANDS = [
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


class TelegramBotRunner:
    """Coordinates bot connection lifecycle, polling/webhook modes, and notifications."""

    def __init__(self, config: BotConfig | None = None) -> None:
        self.config = config or BotConfig()
        self.api = TelegramApiClient()
        self.bridge = ExpressBridge(
            self.config.express_url, self.config.internal_secret
        )
        self.router = UpdateRouter(self.bridge, self.send_message)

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

    @property
    def internal_secret(self) -> str:
        return self.config.internal_secret

    def _get_active_token(self) -> tuple[str | None, str]:
        env_token = self.config.get_env_token()
        if env_token:
            return env_token, "env"
        if self.runtime_token:
            return self.runtime_token, "runtime"
        return None, "none"

    def get_mini_app_url(self, origin_hint: str | None = None) -> str:
        return self.config.get_mini_app_url(origin_hint, self.origin_hint)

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
            self.config.webhook_secret.encode("utf-8"),
        )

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
            if not self.config.get_env_token():
                self.bot_username = None
                self.bot_name = None
                self.mode = "inactive"
                self.last_error = None
        return self.get_status(origin_hint)

    def _connect_and_start(self, origin_hint: str | None = None) -> None:
        with self._lock:
            token = self._get_active_token()[0]
        if not token:
            raise RuntimeError("TELEGRAM_TOKEN_MISSING")

        me = self.api.get_me(token)
        username = me.get("username")
        first_name = me.get("first_name")

        with self._lock:
            self.bot_username = f"@{username}" if username else f"id:{me.get('id')}"
            self.bot_name = first_name or "RoomFlow Bot"
            self.last_error = None
            if origin_hint:
                self.origin_hint = origin_hint

        self.api.set_my_commands(token, BOT_COMMANDS)

        mini_app_url = self.get_mini_app_url(origin_hint)
        if mini_app_url.startswith("https://"):
            self.api.set_chat_menu_button(token, "RoomFlow", mini_app_url)

        if self.config.use_webhook_mode(mini_app_url):
            base = mini_app_url.split("/?")[0]
            self.api.set_webhook(
                token, f"{base}/api/telegram/webhook", self.config.webhook_secret
            )
            with self._lock:
                self.mode = "webhook"
            self.stop_polling()
        else:
            self.api.delete_webhook(token, drop_pending_updates=False)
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
                    updates = self.api.get_updates(
                        token, offset=self.poll_offset, timeout_sec=15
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

    def send_message(
        self, chat_id: int, text: str, origin_hint: str | None = None
    ) -> None:
        token, _ = self._get_active_token()
        if not token:
            return
        markup = build_mini_app_keyboard(self.get_mini_app_url(origin_hint))
        self.api.send_message(token, chat_id, text, reply_markup=markup)

    def handle_update(
        self, update: dict[str, Any], origin_hint: str | None = None
    ) -> None:
        self.router.handle_update(update, origin_hint)

    def verify_web_app_init_data(self, init_data: str) -> dict[str, Any] | None:
        token, _ = self._get_active_token()
        return verify_web_app_init_data(token, init_data)

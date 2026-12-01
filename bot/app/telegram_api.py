from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any


class TelegramApiClient:
    """Thin HTTPS client for Telegram Bot API methods."""

    def call(
        self,
        token: str,
        method: str,
        body: dict[str, Any] | None = None,
        timeout: int = 20,
    ) -> Any:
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

    def get_me(self, token: str) -> dict[str, Any]:
        return self.call(token, "getMe")

    def set_my_commands(self, token: str, commands: list[dict[str, str]]) -> Any:
        return self.call(token, "setMyCommands", {"commands": commands})

    def set_chat_menu_button(self, token: str, text: str, url: str) -> Any:
        return self.call(
            token,
            "setChatMenuButton",
            {
                "menu_button": {
                    "type": "web_app",
                    "text": text,
                    "web_app": {"url": url},
                }
            },
        )

    def set_webhook(self, token: str, url: str, secret_token: str) -> Any:
        return self.call(
            token,
            "setWebhook",
            {
                "url": url,
                "secret_token": secret_token,
            },
        )

    def delete_webhook(self, token: str, drop_pending_updates: bool = False) -> Any:
        return self.call(
            token,
            "deleteWebhook",
            {"drop_pending_updates": drop_pending_updates},
        )

    def get_updates(
        self, token: str, offset: int, timeout_sec: int = 15
    ) -> list[dict[str, Any]]:
        result = self.call(
            token,
            "getUpdates",
            {
                "offset": offset,
                "timeout": timeout_sec,
                "allowed_updates": ["message"],
            },
            timeout=timeout_sec + 10,
        )
        return result if isinstance(result, list) else []

    def send_message(
        self,
        token: str,
        chat_id: int,
        text: str,
        reply_markup: dict[str, Any] | None = None,
    ) -> Any:
        body: dict[str, Any] = {
            "chat_id": chat_id,
            "text": text,
        }
        if reply_markup:
            body["reply_markup"] = reply_markup
        return self.call(token, "sendMessage", body)

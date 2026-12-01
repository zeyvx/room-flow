from __future__ import annotations

from typing import Any, Callable

from bot.app.express_bridge import ExpressBridge
from bot.handlers.commands import handle_help, handle_keys, handle_rooms, handle_start


class UpdateRouter:
    """Routes incoming Telegram updates to domain command handlers."""

    def __init__(
        self,
        bridge: ExpressBridge,
        send_reply: Callable[[int, str, str | None], None],
    ) -> None:
        self.bridge = bridge
        self.send_reply = send_reply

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
        username = (
            from_user.get("username")
            if isinstance(from_user.get("username"), str)
            else None
        )

        first_word = text.strip().split()[0].lower() if text.strip() else "/help"
        command = first_word.split("@")[0]

        linked_user = self.bridge.resolve_user(chat_id, username)

        if command == "/start":
            handle_start(
                chat_id,
                username,
                linked_user,
                self.bridge,
                self.send_reply,
                origin_hint,
            )
            return

        if command == "/keys":
            handle_keys(
                chat_id,
                linked_user,
                self.bridge,
                self.send_reply,
                origin_hint,
            )
            return

        if command == "/rooms":
            handle_rooms(
                chat_id,
                linked_user,
                self.bridge,
                self.send_reply,
                origin_hint,
            )
            return

        handle_help(chat_id, self.send_reply, origin_hint)

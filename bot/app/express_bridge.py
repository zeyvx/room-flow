from __future__ import annotations

import json
import urllib.request
from typing import Any


class ExpressBridge:
    """Internal HTTP bridge calling the Node/Express RoomFlow data service."""

    def __init__(self, base_url: str, internal_secret: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.internal_secret = internal_secret

    def _post(self, path: str, payload: dict[str, Any]) -> dict[str, Any] | None:
        url = f"{self.base_url}{path}"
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
                parsed = json.loads(resp.read().decode("utf-8"))
                return parsed if isinstance(parsed, dict) else None
        except Exception:
            return None

    def resolve_user(
        self, chat_id: int, username: str | None
    ) -> dict[str, Any] | None:
        res = self._post(
            "/api/internal/telegram/resolve-user",
            {"chatId": chat_id, "username": username},
        )
        if not isinstance(res, dict):
            return None
        user = res.get("user")
        return user if isinstance(user, dict) else None

    def get_user_summary(self, user_id: str) -> dict[str, Any]:
        res = self._post("/api/internal/telegram/summary", {"userId": user_id})
        return res if isinstance(res, dict) else {}

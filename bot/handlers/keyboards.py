from __future__ import annotations

from typing import Any


def build_mini_app_keyboard(mini_app_url: str) -> dict[str, Any] | None:
    if not mini_app_url.startswith("https://"):
        return None
    return {
        "inline_keyboard": [
            [
                {
                    "text": "Открыть RoomFlow Mini App",
                    "web_app": {"url": mini_app_url},
                }
            ]
        ]
    }

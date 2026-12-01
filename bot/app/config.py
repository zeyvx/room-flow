from __future__ import annotations

import os
import re
import secrets
from dataclasses import dataclass, field

BOT_TOKEN_PATTERN = re.compile(r"^\d+:[A-Za-z0-9_-]{20,}$")


@dataclass
class BotConfig:
    port: int = field(default_factory=lambda: int(os.environ.get("PORT", "3000")))
    bot_port: int = field(default_factory=lambda: int(os.environ.get("BOT_PORT", "8787")))
    express_url: str = field(
        default_factory=lambda: os.environ.get(
            "EXPRESS_INTERNAL_URL", "http://127.0.0.1:3000"
        ).rstrip("/")
    )
    internal_secret: str = field(
        default_factory=lambda: os.environ.get("BOT_INTERNAL_SECRET", "")
    )
    webhook_secret: str = field(
        default_factory=lambda: (
            os.environ.get("TELEGRAM_WEBHOOK_SECRET", "").strip()
            or secrets.token_hex(24)
        )
    )

    def get_env_token(self) -> str:
        return os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()

    def use_webhook_mode(self, mini_app_url: str) -> bool:
        return (
            os.environ.get("TELEGRAM_USE_WEBHOOK", "").lower() == "true"
            and mini_app_url.startswith("https://")
        )

    def get_mini_app_url(
        self, origin_hint: str | None = None, saved_hint: str | None = None
    ) -> str:
        app_url = os.environ.get("APP_URL", "").strip()
        hint = (origin_hint or "").strip() or (saved_hint or "").strip()
        raw_base = app_url or hint or f"http://localhost:{self.port}"
        clean_base = raw_base.rstrip("/")
        return f"{clean_base}/?surface=miniapp"

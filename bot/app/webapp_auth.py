from __future__ import annotations

import hashlib
import hmac
import json
import re
import time
import urllib.parse
from typing import Any


def verify_web_app_init_data(token: str | None, init_data: str) -> dict[str, Any] | None:
    """Verify Telegram Mini App initData signature via HMAC-SHA256."""
    if not token or not init_data:
        return None

    pairs_raw = urllib.parse.parse_qsl(init_data, keep_blank_values=True)
    params = {k: v for k, v in pairs_raw}

    provided_hash = params.get("hash", "")
    auth_date_str = params.get("auth_date", "")
    if (
        not re.fullmatch(r"[a-f0-9]{64}", provided_hash, re.IGNORECASE)
        or not auth_date_str
    ):
        return None

    try:
        auth_date = int(auth_date_str)
    except ValueError:
        return None

    if abs(int(time.time()) - auth_date) > 86400:
        return None

    check_lines = sorted(f"{k}={v}" for k, v in pairs_raw if k != "hash")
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

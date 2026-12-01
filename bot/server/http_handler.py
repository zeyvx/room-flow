from __future__ import annotations

import hmac
import json
import urllib.parse
from http.server import BaseHTTPRequestHandler
from typing import Any

from bot.app.runner import TelegramBotRunner


def create_http_handler(runner: TelegramBotRunner) -> type[BaseHTTPRequestHandler]:
    class BotControlHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args: Any) -> None:
            return

        def _send_json(self, status_code: int, payload: dict[str, Any]) -> None:
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status_code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def _check_internal_secret(self) -> bool:
            expected = runner.internal_secret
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
                self._send_json(200, runner.get_status(origin_hint))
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
                    self._send_json(
                        400, {"error": "Укажите токен Telegram-бота от @BotFather"}
                    )
                    return
                try:
                    status = runner.set_runtime_token(
                        token, origin_hint if isinstance(origin_hint, str) else None
                    )
                    self._send_json(200, status)
                except Exception as exc:
                    self._send_json(400, {"error": str(exc)})
                return

            if parsed.path == "/disconnect":
                origin_hint = body.get("originHint")
                status = runner.disconnect_runtime(
                    origin_hint if isinstance(origin_hint, str) else None
                )
                self._send_json(200, status)
                return

            if parsed.path == "/verify-init-data":
                init_data = body.get("initData")
                user = (
                    runner.verify_web_app_init_data(init_data)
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
                        runner.send_message(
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
                if not runner.verify_webhook_secret(
                    secret_header if isinstance(secret_header, str) else None
                ):
                    self._send_json(403, {"error": "Invalid webhook secret"})
                    return
                update = body.get("update")
                origin_hint = body.get("originHint")
                if isinstance(update, dict):
                    try:
                        runner.handle_update(
                            update,
                            origin_hint if isinstance(origin_hint, str) else None,
                        )
                    except Exception:
                        pass
                self._send_json(200, {"ok": True})
                return

            self._send_json(404, {"error": "Not found"})

    return BotControlHandler

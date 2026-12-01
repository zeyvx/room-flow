#!/usr/bin/env python3
"""Entry point for the modular RoomFlow Python Telegram Bot service."""

from __future__ import annotations

import signal
import threading
from http.server import ThreadingHTTPServer
from typing import Any

from bot.app.config import BotConfig
from bot.app.runner import TelegramBotRunner
from bot.server.http_handler import create_http_handler


def main() -> None:
    config = BotConfig()
    runner = TelegramBotRunner(config)
    handler_cls = create_http_handler(runner)
    server = ThreadingHTTPServer(("127.0.0.1", config.bot_port), handler_cls)

    def shutdown_handler(_signum: int, _frame: Any) -> None:
        runner.stop_polling()
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, shutdown_handler)
    signal.signal(signal.SIGINT, shutdown_handler)

    boot_thread = threading.Thread(
        target=runner.initialize_on_boot,
        name="telegram-boot",
        daemon=True,
    )
    boot_thread.start()

    print(
        f"RoomFlow Python Telegram Bot service listening on 127.0.0.1:{config.bot_port}",
        flush=True,
    )
    try:
        server.serve_forever()
    finally:
        runner.stop_polling()
        server.server_close()


if __name__ == "__main__":
    main()

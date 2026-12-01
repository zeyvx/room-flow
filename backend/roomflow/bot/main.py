import asyncio
import logging

from aiogram import Bot, Dispatcher

from roomflow.bot.handlers.start import router as start_router
from roomflow.core.config import settings


async def main():
    if not settings.bot_token:
        raise RuntimeError("Укажи BOT_TOKEN в файле .env")

    bot = Bot(token=settings.bot_token)
    dp = Dispatcher()
    dp.include_router(start_router)

    try:
        await dp.start_polling(bot)
    finally:
        await bot.session.close()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(main())

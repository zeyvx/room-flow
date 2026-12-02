import asyncio
import logging

from aiogram import Bot, Dispatcher
from aiogram.filters import CommandStart
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, Message, WebAppInfo

from roomflow.core.config import settings


async def main():
    if not settings.bot_token:
        raise RuntimeError("Укажи BOT_TOKEN в файле .env")

    bot = Bot(token=settings.bot_token)
    dp = Dispatcher()

    @dp.message(CommandStart())
    async def start(message: Message):
        if settings.web_app_url:
            keyboard = InlineKeyboardMarkup(inline_keyboard=[[
                InlineKeyboardButton(
                    text="Открыть RoomFlow",
                    web_app=WebAppInfo(url=settings.web_app_url),
                )
            ]])
            await message.answer("Управление кабинетами и ключами:", reply_markup=keyboard)
        else:
            await message.answer("RoomFlow настроен. Укажи WEB_APP_URL в .env, чтобы открыть Mini App.")

    try:
        await dp.start_polling(bot)
    finally:
        await bot.session.close()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(main())

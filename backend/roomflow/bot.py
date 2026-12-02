import asyncio
from aiogram import Bot, Dispatcher
from aiogram.filters import CommandStart
from aiogram.types import Message, InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo
from roomflow.config import BOT_TOKEN, WEB_APP_URL

async def main():
    if not BOT_TOKEN: raise RuntimeError('Укажи BOT_TOKEN в .env')
    bot=Bot(BOT_TOKEN)
    dp=Dispatcher()
    @dp.message(CommandStart())
    async def start(message:Message):
        keyboard=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='Открыть RoomFlow',web_app=WebAppInfo(url=WEB_APP_URL))]])
        await message.answer('RoomFlow — кабинеты, ключи и расписание.',reply_markup=keyboard)
    await dp.start_polling(bot)

if __name__=='__main__': asyncio.run(main())

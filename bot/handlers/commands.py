from __future__ import annotations

from typing import Any, Callable

from bot.app.express_bridge import ExpressBridge

SendReplyFn = Callable[[int, str, str | None], None]


def handle_start(
    chat_id: int,
    username: str | None,
    linked_user: dict[str, Any] | None,
    bridge: ExpressBridge,
    send_reply: SendReplyFn,
    origin_hint: str | None = None,
) -> None:
    if linked_user:
        summary = bridge.get_user_summary(str(linked_user["id"]))
        my_keys = summary.get("myKeys", [])
        free_rooms = summary.get("freeRooms", [])
        rooms = summary.get("rooms", [])
        lines = [
            "RoomFlow · Учебный диспетчер",
            f"Профиль: {linked_user.get('fullName', '')}",
            f"Статус привязки: подтверждён ({linked_user.get('telegramHandle', '')})",
            f"Ключей на руках: {len(my_keys)}",
            f"Свободно аудиторий: {len(free_rooms)} из {len(rooms)}",
            "",
            "Нажмите кнопку ниже, чтобы открыть Mini App для работы с ключами, расписанием и заявками АХЧ.",
        ]
        send_reply(chat_id, "\n".join(lines), origin_hint)
        return

    handle_hint = f"@{username}" if username else f"ID {chat_id}"
    lines = [
        "RoomFlow · Telegram Mini App",
        f"Ваш аккаунт ({handle_hint}) ещё не привязан к профилю сотрудника.",
        "",
        "Чтобы войти:",
        "1. Откройте Mini App кнопкой ниже и авторизуйтесь по служебному email и паролю — профиль привяжется автоматически.",
        f"2. Либо укажите {handle_hint} в карточке сотрудника в разделе «Корпуса и доступ».",
    ]
    send_reply(chat_id, "\n".join(lines), origin_hint)


def handle_keys(
    chat_id: int,
    linked_user: dict[str, Any] | None,
    bridge: ExpressBridge,
    send_reply: SendReplyFn,
    origin_hint: str | None = None,
) -> None:
    if not linked_user:
        send_reply(
            chat_id,
            "Аккаунт не привязан. Откройте Mini App или выполните /start для привязки профиля.",
            origin_hint,
        )
        return

    summary = bridge.get_user_summary(str(linked_user["id"]))
    my_keys = summary.get("myKeys", [])
    keys = summary.get("keys", [])
    rooms = summary.get("rooms", [])
    room_by_id = {r["id"]: r for r in rooms if isinstance(r, dict) and "id" in r}

    if not my_keys:
        busy_count = sum(1 for k in keys if k.get("status") != "available")
        send_reply(
            chat_id,
            f"У вас сейчас нет ключей на руках. Всего в корпусе занято ключей: {busy_count}.",
            origin_hint,
        )
        return

    key_lines = []
    for k in my_keys:
        rm = room_by_id.get(k.get("roomId"))
        suffix = f" (Ауд. {rm['number']} — {rm['name']})" if rm else ""
        key_lines.append(f"• {k.get('code', '')}{suffix}")
    send_reply(
        chat_id,
        "\n".join([f"Ключи на руках ({len(my_keys)}):", *key_lines]),
        origin_hint,
    )


def handle_rooms(
    chat_id: int,
    linked_user: dict[str, Any] | None,
    bridge: ExpressBridge,
    send_reply: SendReplyFn,
    origin_hint: str | None = None,
) -> None:
    if not linked_user:
        send_reply(
            chat_id,
            "Аккаунт не привязан. Выполните /start или откройте Mini App.",
            origin_hint,
        )
        return

    summary = bridge.get_user_summary(str(linked_user["id"]))
    rooms = summary.get("rooms", [])
    free_rooms = summary.get("freeRooms", [])
    maint = sum(1 for r in rooms if r.get("status") == "maintenance")
    send_reply(
        chat_id,
        "\n".join(
            [
                "Сводка по аудиториям:",
                f"• Всего: {len(rooms)}",
                f"• Свободно сейчас: {len(free_rooms)}",
                f"• На обслуживании (АХЧ): {maint}",
            ]
        ),
        origin_hint,
    )


def handle_help(
    chat_id: int,
    send_reply: SendReplyFn,
    origin_hint: str | None = None,
) -> None:
    send_reply(
        chat_id,
        "\n".join(
            [
                "Команды бота RoomFlow:",
                "/start — открыть Mini App и статус профиля",
                "/keys — мои ключи на руках",
                "/rooms — сводка по аудиториям",
                "/help — справка",
            ]
        ),
        origin_hint,
    )

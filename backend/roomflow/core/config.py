from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "RoomFlow"
    debug: bool = False
    database_url: str = "postgresql+asyncpg://postgres:password@localhost:5432/roomflow"
    bot_token: str = ""
    admin_telegram_ids: str = ""
    admin_institutions: str = ""
    institution_name: str = "Моё образовательное учреждение"
    web_app_url: str = ""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


settings = Settings()


def get_admin_institutions() -> dict[int, str]:
    result = {}
    for item in settings.admin_institutions.split(";"):
        if ":" not in item:
            continue
        telegram_id, name = item.split(":", 1)
        if telegram_id.strip().isdigit() and name.strip():
            result[int(telegram_id.strip())] = name.strip()
    return result


def get_admin_ids() -> set[int]:
    ids = {
        int(value.strip())
        for value in settings.admin_telegram_ids.split(",")
        if value.strip().isdigit()
    }
    return ids | set(get_admin_institutions())

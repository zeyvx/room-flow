from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "RoomFlow"
    debug: bool = False
    database_url: str = "postgresql+asyncpg://postgres:password@localhost:5432/roomflow"
    bot_token: str = ""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


settings = Settings()

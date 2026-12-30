from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Process configuration. JWT_SECRET_KEY is reserved for a later auth milestone."""

    app_env: str
    database_url: str
    jwt_secret_key: str
    storage_root: str
    cors_origins: Annotated[list[str], NoDecode]

    model_config = SettingsConfigDict(
        env_file=BACKEND_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("app_env", "database_url", "jwt_secret_key", "storage_root")
    @classmethod
    def require_non_empty(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("must not be empty")
        return stripped

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            origins = [item.strip() for item in value.split(",") if item.strip()]
            if not origins:
                raise ValueError("CORS_ORIGINS must include at least one origin")
            return origins
        if not value:
            raise ValueError("CORS_ORIGINS must include at least one origin")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()

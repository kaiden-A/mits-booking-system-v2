from functools import lru_cache
from typing import Annotated, Any

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode


class Settings(BaseSettings):
    database_url: str
    zitadel_issuer: str
    zitadel_audience: str
    zitadel_required_role: Annotated[list[str], NoDecode] = ["guru_biasa", "admin_sekolah", "super_admin"]
    admin_roles: Annotated[list[str], NoDecode] = ["admin_sekolah", "super_admin"]
    frontend_origin: Annotated[list[str], NoDecode] = ["http://localhost:3000"]

    venue_open: str = "07:30"
    venue_close: str = "23:30"
    school_tz: str = "Asia/Kuala_Lumpur"

    notification_lead_minutes: int = 15
    email_api: str = ""
    api_key: str = ""
    email_from: str = "noreply@mits.edu.my"
    email_enabled: bool = False
    internal_secret: str = ""

    model_config = {"env_file": ".env", "extra": "ignore"}

    @field_validator("zitadel_required_role", "admin_roles", "frontend_origin", mode="before")
    @classmethod
    def split_list(cls, value: Any) -> Any:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    @property
    def issuer(self) -> str:
        return self.zitadel_issuer.rstrip("/")

    @property
    def sqlalchemy_url(self) -> str:
        if self.database_url.startswith("postgresql://"):
            return self.database_url.replace("postgresql://", "postgresql+psycopg://", 1)
        return self.database_url


@lru_cache
def get_settings() -> Settings:
    return Settings()
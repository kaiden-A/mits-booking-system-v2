from functools import lru_cache
from typing import Annotated, Any, Literal

from pydantic import AliasChoices, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode

DEV_SECRET = "dev-only-insecure-secret"


class Settings(BaseSettings):
    database_url: str

    # --- Zitadel (server-side OIDC only; the Next client never sees these) ---
    zitadel_issuer: str
    zitadel_client_id: str
    # The project whose roles are asserted in the ID token. Also accepted as
    # ZITADEL_AUDIENCE for older deployments.
    zitadel_project_id: str = Field(
        default="",
        validation_alias=AliasChoices("ZITADEL_PROJECT_ID", "ZITADEL_AUDIENCE"),
    )
    # Optional org restriction and branding. Leave empty to allow any org that
    # holds the required project role.
    zitadel_org_id: str = ""
    zitadel_redirect_uri: str = "http://localhost:3000/api/auth/callback"
    zitadel_post_logout_uri: str = "http://localhost:3000/login"
    zitadel_required_role: Annotated[list[str], NoDecode] = ["guru_biasa", "admin_sekolah", "super_admin"]
    admin_roles: Annotated[list[str], NoDecode] = ["admin_sekolah", "super_admin"]

    # --- server sessions -----------------------------------------------------
    app_secret: str = DEV_SECRET
    app_env: Literal["dev", "prod"] = "dev"
    session_cookie_name: str = "app_session"
    session_ttl_days: int = 30
    admin_session_ttl_days: int = 7
    cookie_secure: bool = False

    # --- domain --------------------------------------------------------------
    venue_open: str = "07:30"
    venue_close: str = "23:30"
    school_tz: str = "Asia/Kuala_Lumpur"

    notification_lead_minutes: int = 15
    brevo_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("BREVO_API_KEY", "EMAIL_API_KEY"),
    )
    email_from: str = "noreply@mits.edu.my"
    email_from_name: str = "MITS Booking"
    email_enabled: bool = False
    internal_secret: str = ""

    model_config = {"env_file": ".env", "extra": "ignore"}

    @field_validator("zitadel_required_role", "admin_roles", mode="before")
    @classmethod
    def split_list(cls, value: Any) -> Any:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    @model_validator(mode="after")
    def prod_needs_real_secret(self) -> "Settings":
        if self.app_env == "prod" and self.app_secret == DEV_SECRET:
            raise ValueError("APP_SECRET must be set when APP_ENV=prod")
        return self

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

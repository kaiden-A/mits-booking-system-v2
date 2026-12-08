from urllib.parse import urlsplit

from starlette.requests import Request

from app.config import Settings

DEV_COOKIE = "app_dev"
DEV_HEADER = "x-dev-login"


def dev_mode_active(settings: Settings) -> bool:
    """True only when the app is explicitly running the dev login."""
    return (
        settings.app_env == "dev"
        and settings.dev_login_enabled
        and bool(settings.database_url_dev)
    )


def is_dev_request(request: Request, settings: Settings) -> bool:
    return dev_mode_active(settings) and request.cookies.get(DEV_COOKIE) == "1"


def database_target(url: str) -> dict[str, str]:
    """Safe database identity for the dev login screen (no credentials)."""
    parts = urlsplit(url)
    return {
        "host": parts.hostname or "",
        "name": parts.path.lstrip("/"),
    }

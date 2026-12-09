import logging

from fastapi import FastAPI

from app import errors
from app.config import get_settings
from app.routers import auth, admin, dev_auth, internal, notifications, reservations, users, venues
from app.services.dev_mode import database_target, dev_mode_active

errors.configure_logging()

settings = get_settings()

app = FastAPI(
    title="MITS Booking API",
    version="0.1.0",
    description="MITS Booking v3 backend - Next.js + FastAPI + Neon",
)

errors.install(app)

# Same-origin only: the browser talks to Next, which rewrites /api to this
# service. Do not add CORS unless the client and API are genuinely split.

app.include_router(auth.router)
app.include_router(venues.router)
app.include_router(reservations.router)
app.include_router(users.router)
app.include_router(notifications.router)
app.include_router(admin.router)
app.include_router(internal.router)

if dev_mode_active(settings):
    app.include_router(dev_auth.router)
    _dev_db = database_target(settings.database_url_dev)
    logging.getLogger(__name__).warning(
        "DEV LOGIN ENABLED — dev database %s/%s",
        _dev_db["host"],
        _dev_db["name"],
    )


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


@app.get("/health")
def health():
    """Alias for external health checkers that use /health."""
    return {"status": "ok"}

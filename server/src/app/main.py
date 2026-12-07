from fastapi import FastAPI

from app.config import get_settings
from app.routers import auth, admin, internal, notifications, reservations, users, venues

settings = get_settings()

app = FastAPI(
    title="MITS Booking API",
    version="0.1.0",
    description="MITS Booking v3 backend - Next.js + FastAPI + Neon",
)

# Same-origin only: the browser talks to Next, which rewrites /api to this
# service. Do not add CORS unless the client and API are genuinely split.

app.include_router(auth.router)
app.include_router(venues.router)
app.include_router(reservations.router)
app.include_router(users.router)
app.include_router(notifications.router)
app.include_router(admin.router)
app.include_router(internal.router)


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


@app.get("/health")
def health():
    """Alias for external health checkers that use /health."""
    return {"status": "ok"}

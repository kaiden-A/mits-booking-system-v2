from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import admin, internal, notifications, reservations, users, venues

settings = get_settings()

app = FastAPI(
    title="MITS Booking API",
    version="0.1.0",
    description="MITS Booking v3 backend - Next.js + FastAPI + Neon",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.frontend_origin,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(venues.router)
app.include_router(reservations.router)
app.include_router(users.router)
app.include_router(notifications.router)
app.include_router(admin.router)
app.include_router(internal.router)


@app.get("/healthz")
def healthz():
    return {"status": "ok"}
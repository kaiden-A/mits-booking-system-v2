from fastapi import HTTPException, Request, status
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import get_settings
from app.services.dev_mode import dev_mode_active, is_dev_request

settings = get_settings()

engine = create_engine(
    settings.sqlalchemy_url,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

# A second database for dev personas. It is only created when the dev login is
# explicitly enabled, and only used for requests carrying the app_dev cookie.
dev_engine = None
DevSessionLocal = None
if dev_mode_active(settings):
    dev_engine = create_engine(
        settings.dev_sqlalchemy_url,
        pool_pre_ping=True,
        pool_size=2,
        max_overflow=3,
    )
    DevSessionLocal = sessionmaker(bind=dev_engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db(request: Request):
    factory = DevSessionLocal if is_dev_request(request, settings) else SessionLocal
    db = factory()
    try:
        yield db
    finally:
        db.close()


def get_dev_db():
    if DevSessionLocal is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dev login tidak diaktifkan.",
        )
    db = DevSessionLocal()
    try:
        yield db
    finally:
        db.close()

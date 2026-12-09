from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.users import User
from app.services.availability import fmt_time, today_myt

LAST_LOGIN_THROTTLE = timedelta(minutes=10)


def upsert_user(
    db: Session,
    sub: str,
    name: str,
    email: str,
    roles: list[str],
    email_verified: bool | None = None,
) -> User:
    user = db.execute(select(User).where(User.zitadel_sub == sub)).scalar_one_or_none()
    roles_csv = ",".join(roles)
    if user:
        if name:
            user.name = name
        if email:
            user.email = email
        user.roles = roles_csv
        if email_verified is not None:
            user.email_verified = email_verified
        if user.last_login_at is None or user.last_login_at < datetime.now(timezone.utc) - LAST_LOGIN_THROTTLE:
            user.last_login_at = datetime.now(timezone.utc)
    else:
        user = User(
            zitadel_sub=sub,
            name=name or "",
            email=email or "",
            roles=roles_csv,
            email_verified=email_verified,
            last_login_at=datetime.now(timezone.utc),
        )
        db.add(user)
    db.commit()
    db.refresh(user)
    return user


def list_users(db: Session) -> list[dict[str, Any]]:
    users = db.scalars(select(User).order_by(User.name)).all()
    return [
        {
            "id": u.id,
            "name": u.name,
            "email": u.email,
            "roles": [r for r in u.roles.split(",") if r],
            "is_active": u.is_active,
        }
        for u in users
    ]


def set_user_active(db: Session, user_id, is_active: bool) -> dict[str, Any]:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemui.")
    user.is_active = is_active
    db.commit()
    return {"id": user.id, "name": user.name, "email": user.email, "is_active": user.is_active}


def reservation_to_out(res, venue_name: str, venue_location: str, today) -> dict[str, Any]:
    duration_min = to_minutes(res.end_time) - to_minutes(res.start_time)
    return {
        "id": res.id,
        "venue_id": res.venue_id,
        "venue_name": venue_name,
        "venue_location": venue_location,
        "booking_date": res.booking_date,
        "start_time": fmt_time(res.start_time),
        "end_time": fmt_time(res.end_time),
        "duration_min": duration_min,
        "reason": res.reason,
        "status": "upcoming" if res.booking_date >= today else "completed",
    }


def to_minutes(value) -> int:
    return value.hour * 60 + value.minute
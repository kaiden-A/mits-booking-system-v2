from datetime import date, time
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.reservations import Reservation
from app.models.time_slots import TimeSlot
from app.models.users import User
from app.models.venues import Venue


def to_minutes(value: time) -> int:
    return value.hour * 60 + value.minute


def add_minutes(value: time, minutes: int) -> time:
    total = to_minutes(value) + minutes
    hour = (total // 60) % 24
    return time(hour=hour, minute=total % 60)


def fmt_time(value: time) -> str:
    return value.strftime("%H:%M")


def parse_date(value: str) -> date:
    return date.fromisoformat(value)


def today_myt(db: Session) -> date:
    settings = get_settings()
    return db.execute(text("SELECT (CURRENT_TIMESTAMP AT TIME ZONE :tz)::date"), {"tz": settings.school_tz}).scalar_one()


def venue_with_key(db: Session, venue: Venue) -> dict[str, Any]:
    return {
        "id": venue.id,
        "name": venue.name,
        "location": venue.location,
        "capacity": venue.capacity,
        "active": venue.active,
        "key_status": venue.key_status,
        "key_holder": venue.key_holder,
    }


def list_availability(
    db: Session, venue: Venue, target_date: date, duration_min: int, current_user_id=None
) -> list[dict[str, Any]]:
    settings = get_settings()
    open_min = to_minutes(time.fromisoformat(settings.venue_open))
    close_min = to_minutes(time.fromisoformat(settings.venue_close))
    today = today_myt(db)

    bookings = db.execute(
        select(Reservation, User.name)
        .join(User, Reservation.user_id == User.id)
        .where(Reservation.venue_id == venue.id, Reservation.booking_date == target_date)
    ).all()

    slots = db.scalars(select(TimeSlot).order_by(TimeSlot.start_time)).all()

    result: list[dict[str, Any]] = []
    for slot in slots:
        start = slot.start_time
        start_min = to_minutes(start)
        end = add_minutes(start, duration_min)
        end_min = start_min + duration_min

        if not venue.active:
            status = "inactive"
        elif target_date < today:
            status = "past"
        elif end_min > close_min or start_min < open_min:
            status = "beyond"
        else:
            overlappers = [
                (res, name)
                for res, name in bookings
                if start_min < to_minutes(res.end_time) and to_minutes(res.start_time) < end_min
            ]
            if not overlappers:
                status = "available"
            elif current_user_id is not None and all(res.user_id == current_user_id for res, _ in overlappers):
                status = "mine"
            else:
                status = "booked"

        owner = ""
        if status in ("booked", "mine"):
            names = sorted({name for _, name in bookings if _overlaps(res=_, start_min=start_min, end_min=end_min)})
            owner = ", ".join(names)
        result.append({"start": fmt_time(start), "end": fmt_time(end), "status": status, "owner": owner})
    return result


def _overlaps(res, start_min: int, end_min: int) -> bool:
    return start_min < to_minutes(res.end_time) and to_minutes(res.start_time) < end_min


def day_lane(db: Session, venue: Venue, target_date: date, current_user_id=None) -> list[dict[str, Any]]:
    settings = get_settings()
    open_min = to_minutes(time.fromisoformat(settings.venue_open))
    close_min = to_minutes(time.fromisoformat(settings.venue_close))

    rows = db.execute(
        select(Reservation, User.name)
        .join(User, Reservation.user_id == User.id)
        .where(Reservation.venue_id == venue.id, Reservation.booking_date == target_date)
        .order_by(Reservation.start_time)
    ).all()

    segments: list[dict[str, Any]] = []
    cursor = open_min
    for res, name in rows:
        start = to_minutes(res.start_time)
        end = to_minutes(res.end_time)
        if start > cursor:
            segments.append(
                {"type": "free", "start": fmt_time(_from_minutes(cursor)), "end": fmt_time(_from_minutes(start))}
            )
        segments.append(
            {
                "type": "booked",
                "start": fmt_time(res.start_time),
                "end": fmt_time(res.end_time),
                "user_name": name,
                "reason": res.reason,
                "duration_min": end - start,
                "is_mine": current_user_id is not None and res.user_id == current_user_id,
            }
        )
        cursor = max(cursor, end)
    if cursor < close_min:
        segments.append(
            {"type": "free", "start": fmt_time(_from_minutes(cursor)), "end": fmt_time(_from_minutes(close_min))}
        )
    return segments


def _from_minutes(minutes: int) -> time:
    return time(hour=minutes // 60, minute=minutes % 60)
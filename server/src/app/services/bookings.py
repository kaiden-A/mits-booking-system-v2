import logging
from datetime import date, time, timedelta
from typing import Any

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.reservations import Reservation
from app.models.time_slots import TimeSlot
from app.models.users import User
from app.models.venues import Venue
from app.services import notifications
from app.services.availability import today_myt, to_minutes

logger = logging.getLogger(__name__)


def _fmt_hm(value: time) -> str:
    return value.strftime("%H:%M")


def _conflict_entry(start: time, end: time, owner: str) -> dict[str, Any]:
    return {"start": _fmt_hm(start), "end": _fmt_hm(end), "owner": owner}


def create_reservations(
    db: Session, venue: Venue, target_date: date, start_times: list[str], duration_min: int, reason: str, user_id
) -> dict[str, Any]:
    settings = get_settings()
    open_min = to_minutes(time.fromisoformat(settings.venue_open))
    close_min = to_minutes(time.fromisoformat(settings.venue_close))
    today = today_myt(db)

    if target_date < today:
        raise HTTPException(status_code=400, detail="Sila pilih tarikh hari ini atau tarikh akan datang.")
    if not venue.active:
        raise HTTPException(status_code=400, detail="Ruang ini tidak aktif.")

    starts = sorted(set(start_times))
    valid: list[time] = []
    for raw in starts:
        start = time.fromisoformat(raw)
        if start.minute % 15 != 0:
            raise HTTPException(status_code=400, detail=f"Slot {raw} mesti bermula pada sela 15 minit.")
        if to_minutes(start) < open_min or to_minutes(start) + duration_min > close_min:
            continue
        valid.append(start)

    rows = db.execute(
        select(Reservation, User.name)
        .join(User, Reservation.user_id == User.id)
        .where(Reservation.venue_id == venue.id, Reservation.booking_date == target_date)
    ).all()

    candidates: list[time] = []
    conflicts: list[dict[str, Any]] = []
    for start in valid:
        start_min = to_minutes(start)
        end_min = start_min + duration_min
        overlappers = [
            name for res, name in rows if start_min < to_minutes(res.end_time) and to_minutes(res.start_time) < end_min
        ]
        if overlappers:
            conflicts.append(_conflict_entry(start, time.fromisoformat(_fmt_hm(_end_time(start, duration_min))), ", ".join(sorted(set(overlappers)))))
        else:
            candidates.append(start)

    created: list[str] = []
    created_slots: list[dict[str, Any]] = []
    if candidates:
        stmt = (
            insert(Reservation)
            .values(
                [
                    {
                        "venue_id": venue.id,
                        "user_id": user_id,
                        "booking_date": target_date,
                        "start_time": start,
                        "end_time": _end_time(start, duration_min),
                        "reason": reason,
                    }
                    for start in candidates
                ]
            )
            .on_conflict_do_nothing()
            .returning(Reservation.id, Reservation.start_time)
        )
        created_rows = db.execute(stmt).all()
        created = [_fmt_hm(row.start_time) for row in created_rows]
        created_slots = [
            {
                "id": row.id,
                "start": _fmt_hm(row.start_time),
                "end": _fmt_hm(_end_time(row.start_time, duration_min)),
            }
            for row in created_rows
        ]

    lost = set(_fmt_hm(c) for c in candidates) - set(created)
    if lost:
        for raw in lost:
            start = time.fromisoformat(raw)
            start_min = to_minutes(start)
            end_min = start_min + duration_min
            names = [
                name
                for res, name in rows
                if start_min < to_minutes(res.end_time) and to_minutes(res.start_time) < end_min
            ]
            conflicts.append(
                _conflict_entry(start, time.fromisoformat(_fmt_hm(_end_time(start, duration_min))), ", ".join(sorted(set(names))))
            )

    user = db.get(User, user_id) if created_slots else None
    db.commit()

    if user:
        try:
            notifications.send_booking_confirmation(
                db, user, venue, target_date, reason, created_slots
            )
        except Exception:
            logger.exception("booking confirmation email failed")

    return {"created": created, "conflicts": conflicts}


def _end_time(start: time, duration_min: int) -> time:
    total = to_minutes(start) + duration_min
    return time(hour=(total // 60) % 24, minute=total % 60)


def mass_book(
    db: Session, venue: Venue, user_id, date_begin: date, date_end: date, duration_min: int, reason: str
) -> dict[str, Any]:
    settings = get_settings()
    open_min = to_minutes(time.fromisoformat(settings.venue_open))
    close_min = to_minutes(time.fromisoformat(settings.venue_close))
    today = today_myt(db)

    if date_end < date_begin:
        raise HTTPException(status_code=400, detail="Tarikh tamat mesti selepas tarikh mula.")
    if date_begin < today:
        raise HTTPException(status_code=400, detail="Tarikh lalu tidak boleh ditempah.")
    if not venue.active:
        raise HTTPException(status_code=400, detail="Ruang ini tidak aktif.")

    slots = db.scalars(select(TimeSlot).order_by(TimeSlot.start_time)).all()
    all_bookings = db.execute(
        select(Reservation, User.name)
        .join(User, Reservation.user_id == User.id)
        .where(
            Reservation.venue_id == venue.id,
            Reservation.booking_date >= date_begin,
            Reservation.booking_date <= date_end,
        )
    ).all()

    by_date: dict[date, list[tuple[Reservation, str]]] = {}
    for res, name in all_bookings:
        by_date.setdefault(res.booking_date, []).append((res, name))

    dates: list[date] = []
    candidates: list[dict[str, Any]] = []
    skipped = 0
    cursor = date_begin
    while cursor <= date_end:
        dates.append(cursor)
        existing = by_date.get(cursor, [])
        for slot in slots:
            start_min = to_minutes(slot.start_time)
            if start_min < open_min or start_min + duration_min > close_min:
                continue
            if any(
                start_min < to_minutes(res.end_time) and to_minutes(res.start_time) < start_min + duration_min
                for res, _ in existing
            ):
                skipped += 1
            else:
                candidates.append(
                    {
                        "venue_id": venue.id,
                        "user_id": user_id,
                        "booking_date": cursor,
                        "start_time": slot.start_time,
                        "end_time": _end_time(slot.start_time, duration_min),
                        "reason": reason,
                    }
                )
        cursor += timedelta(days=1)

    created_rows = []
    if candidates:
        stmt = (
            insert(Reservation)
            .values(candidates)
            .on_conflict_do_nothing()
            .returning(Reservation.id)
        )
        created_rows = db.execute(stmt).all()
    created = len(created_rows)

    conflict_count = skipped + (len(candidates) - created)
    user = db.get(User, user_id) if created else None
    db.commit()

    if user:
        try:
            notifications.send_bulk_booking_confirmation(
                user, venue, date_begin, date_end, duration_min, reason, created
            )
        except Exception:
            logger.exception("bulk booking confirmation email failed")

    return {"created_count": created, "conflict_count": conflict_count, "dates_count": len(dates)}


def delete_reservation(db: Session, reservation_id, user_id, is_admin: bool = False) -> None:
    res = db.get(Reservation, reservation_id)
    if not res:
        raise HTTPException(status_code=404, detail="Tempahan tidak ditemui.")
    if not is_admin and res.user_id != user_id:
        raise HTTPException(status_code=403, detail="Anda tidak mempunyai kebenaran untuk membatalkan tempahan ini.")

    user = db.get(User, res.user_id)
    venue = db.get(Venue, res.venue_id)
    booking_date = res.booking_date
    start_time = _fmt_hm(res.start_time)
    end_time = _fmt_hm(res.end_time)
    reason = res.reason

    db.execute(delete(Reservation).where(Reservation.id == reservation_id))
    db.commit()

    if user and venue:
        try:
            notifications.send_booking_cancellation(
                user, venue, booking_date, start_time, end_time, reason
            )
        except Exception:
            logger.exception("booking cancellation email failed")


def count_bookings(db: Session, venue_id, target_date: date) -> int:
    return db.execute(
        select(func.count(Reservation.id)).where(
            Reservation.venue_id == venue_id, Reservation.booking_date == target_date
        )
    ).scalar_one()
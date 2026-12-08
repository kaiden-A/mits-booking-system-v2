from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select, text, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.notifications import Notification
from app.models.reservations import Reservation
from app.models.users import User
from app.models.venues import Venue
from app.services import notifier

TITLE = "Jangan lupa menandatangani buku kunci"
MESSAGE = (
    "Tempahan anda di {venue} bermula pada {start}. Sila tandatangani buku kunci "
    "di pejabat sebelum menggunakan venue."
)


def _due_bookings(db: Session, now: datetime) -> list[tuple[Reservation, User, Venue]]:
    settings = get_settings()
    lead = timedelta(minutes=settings.notification_lead_minutes)
    window_end = now + lead
    rows = db.execute(
        select(Reservation, User, Venue)
        .join(User, User.id == Reservation.user_id)
        .join(Venue, Venue.id == Reservation.venue_id)
        .where(
            text(
                "(booking_date + start_time) AT TIME ZONE :tz >= :now"
                " AND (booking_date + start_time) AT TIME ZONE :tz <= :window_end"
            ),
        )
        .params(
            tz=settings.school_tz,
            now=now,
            window_end=window_end,
        )
    ).all()
    return [(res, user, venue) for res, user, venue in rows]


def compute_due(db: Session, now: datetime | None = None) -> dict[str, Any]:
    settings = get_settings()
    now = now or datetime.now(timezone.utc)
    created = 0
    sent = 0
    skipped = 0

    for res, user, venue in _due_bookings(db, now):
        if not user.is_active:
            skipped += 1
            continue
        stmt = (
            insert(Notification)
            .values(
                user_id=user.id,
                booking_id=res.id,
                type="booking_reminder",
                title=TITLE,
                message=MESSAGE.format(venue=venue.name, start=res.start_time.strftime("%H:%M")),
                scheduled_for=now,
            )
            .on_conflict_do_nothing(index_elements=["booking_id", "type"])
            .returning(Notification.id)
        )
        inserted = db.execute(stmt).scalar_one_or_none()
        if inserted is None:
            skipped += 1
            continue
        created += 1

        email_ok = notifier.send_html(
            user.email,
            f"Peringatan: {venue.name} pada {res.start_time.strftime('%H:%M')}",
            to_name=user.name,
            tags=["booking_reminder"],
            html_content=notifier.render_template(
                "booking_reminder.html.j2",
                user_name=user.name,
                venue_name=venue.name,
                venue_location=venue.location,
                booking_date=res.booking_date.isoformat(),
                start_time=res.start_time.strftime("%H:%M"),
                end_time=res.end_time.strftime("%H:%M"),
                reason=res.reason,
            ),
        )
        if email_ok:
            db.execute(
                update(Notification)
                .where(Notification.id == inserted)
                .values(sent_at=func.now())
            )
            sent += 1

    db.commit()
    return {"created": created, "sent": sent, "skipped": skipped}


def list_for_user(db: Session, user_id) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Notification)
        .where(Notification.user_id == user_id)
        .order_by(Notification.created_at.desc())
        .limit(30)
    ).all()
    return [
        {
            "id": n.id,
            "booking_id": n.booking_id,
            "type": n.type,
            "title": n.title,
            "message": n.message,
            "scheduled_for": n.scheduled_for,
            "sent_at": n.sent_at,
            "read_at": n.read_at,
            "created_at": n.created_at,
        }
        for n in rows
    ]


def unread_count(db: Session, user_id) -> int:
    return db.execute(
        select(func.count(Notification.id)).where(
            Notification.user_id == user_id, Notification.read_at.is_(None)
        )
    ).scalar_one()


def mark_read(db: Session, user_id, notification_id) -> None:
    row = db.execute(
        select(Notification).where(
            Notification.id == notification_id, Notification.user_id == user_id
        )
    ).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Notifikasi tidak ditemui")
    row.read_at = datetime.now(timezone.utc)
    db.commit()


def mark_all_read(db: Session, user_id) -> None:
    db.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.read_at.is_(None))
        .values(read_at=datetime.now(timezone.utc))
    )
    db.commit()

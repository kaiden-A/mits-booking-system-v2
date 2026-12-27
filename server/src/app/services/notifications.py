import logging
from datetime import date, datetime, timedelta, timezone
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

logger = logging.getLogger(__name__)

TITLE = "Peringatan Tempahan"
MESSAGE = (
    "Tempahan anda di {venue} akan bermula pada {start}. Sila tandatangani buku kunci "
    "di pejabat sebelum menggunakan ruang."
)
CONFIRMED_TITLE = "Tempahan Disahkan"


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
            f"Peringatan Tempahan: {venue.name} pada {res.start_time.strftime('%H:%M')}",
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


def send_booking_confirmation(
    db: Session,
    user: User,
    venue: Venue,
    booking_date: date,
    reason: str,
    slots: list[dict[str, Any]],
) -> bool:
    """Email one summary for every reservation created by a single booking action."""
    if not slots:
        return False

    now = datetime.now(timezone.utc)
    date_text = booking_date.isoformat()
    try:
        html_content = notifier.render_template(
            "booking_confirmed.html.j2",
            user_name=user.name,
            venue_name=venue.name,
            venue_location=venue.location,
            booking_date=date_text,
            reason=reason,
            slots=slots,
        )
    except Exception:
        logger.exception("[email] failed to render booking confirmation")
        return False

    email_ok = notifier.send_html(
        user.email,
        f"Tempahan Disahkan: {venue.name} pada {date_text}",
        to_name=user.name,
        tags=["booking_confirmed"],
        html_content=html_content,
    )

    for slot in slots:
        db.execute(
            insert(Notification)
            .values(
                user_id=user.id,
                booking_id=slot["id"],
                type="booking_confirmed",
                title=CONFIRMED_TITLE,
                message=(
                    f"Tempahan anda di {venue.name} pada {date_text} "
                    f"({slot['start']}–{slot['end']}) telah disahkan."
                ),
                scheduled_for=now,
                sent_at=now if email_ok else None,
            )
            .on_conflict_do_nothing(index_elements=["booking_id", "type"])
        )
    db.commit()
    return email_ok


def send_booking_cancellation(
    user: User,
    venue: Venue,
    booking_date: date,
    start_time: str,
    end_time: str,
    reason: str,
) -> bool:
    date_text = booking_date.isoformat()
    try:
        html_content = notifier.render_template(
            "booking_cancelled.html.j2",
            user_name=user.name,
            venue_name=venue.name,
            venue_location=venue.location,
            booking_date=date_text,
            start_time=start_time,
            end_time=end_time,
            reason=reason,
        )
    except Exception:
        logger.exception("[email] failed to render booking cancellation")
        return False

    return notifier.send_html(
        user.email,
        f"Tempahan Dibatalkan: {venue.name} pada {date_text}",
        to_name=user.name,
        tags=["booking_cancelled"],
        html_content=html_content,
    )


def send_bulk_booking_confirmation(
    user: User,
    venue: Venue,
    date_begin: date,
    date_end: date,
    duration_min: int,
    reason: str,
    created_count: int,
) -> bool:
    """Email one digest for an admin mass-booking run instead of one mail per slot."""
    begin_text = date_begin.isoformat()
    end_text = date_end.isoformat()
    try:
        html_content = notifier.render_template(
            "booking_confirmed_bulk.html.j2",
            user_name=user.name,
            venue_name=venue.name,
            venue_location=venue.location,
            date_begin=begin_text,
            date_end=end_text,
            duration_min=duration_min,
            reason=reason,
            created_count=created_count,
        )
    except Exception:
        logger.exception("[email] failed to render bulk booking confirmation")
        return False

    return notifier.send_html(
        user.email,
        f"Tempahan Pukal Disahkan: {venue.name} ({begin_text} – {end_text})",
        to_name=user.name,
        tags=["booking_confirmed_bulk"],
        html_content=html_content,
    )


ANNOUNCEMENT_CATEGORY_LABELS = {
    "Booking": "Tempahan",
    "Facilities": "Kemudahan",
    "General": "Umum",
    "Event": "Acara",
}


def broadcast_announcement(
    db: Session,
    title: str,
    description: str,
    category: str,
) -> int:
    """Email every active user about a newly published announcement."""
    users = db.execute(
        select(User.name, User.email)
        .where(User.is_active.is_(True))
        .order_by(User.created_at)
    ).all()
    if not users:
        return 0

    category_label = ANNOUNCEMENT_CATEGORY_LABELS.get(category, category)
    subject = f"Notis {category_label}: {title}"
    messages: list[dict[str, Any]] = []
    for name, email in users:
        try:
            html_content = notifier.render_template(
                "announcement.html.j2",
                user_name=name,
                title=title,
                description=description,
                category_label=category_label,
            )
        except Exception:
            logger.exception("[email] failed to render announcement for %s", email)
            continue
        messages.append(
            {
                "to_email": email,
                "to_name": name,
                "subject": subject,
                "html_content": html_content,
            }
        )

    return notifier.send_bulk_html(messages, tags=["announcement"])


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
        raise HTTPException(status_code=404, detail="Notifikasi tidak ditemui.")
    row.read_at = datetime.now(timezone.utc)
    db.commit()


def mark_all_read(db: Session, user_id) -> None:
    db.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.read_at.is_(None))
        .values(read_at=datetime.now(timezone.utc))
    )
    db.commit()

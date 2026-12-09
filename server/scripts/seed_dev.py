"""Seed the dev database without touching production.

Usage:
    uv run python -m scripts.seed_dev            # idempotent upsert
    uv run python -m scripts.seed_dev --reset    # truncate dev data first

The target is ALWAYS DATABASE_URL_DEV. The script refuses to run against the
production DATABASE_URL or when APP_ENV is not "dev".
"""

import argparse
import sys
import uuid
from datetime import date, datetime, time as dt_time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from sqlalchemy import create_engine, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app import models  # noqa: F401  registers every table on Base.metadata
from app.config import get_settings
from app.database import Base
from app.models.news import News
from app.models.notifications import Notification
from app.models.reservations import Reservation
from app.models.users import User
from app.models.venues import Venue
from app.services.dev_mode import database_target
from scripts.seed import seed_time_slots

NAMESPACE = uuid.UUID("6ba7b811-9dad-11d1-80b4-00c04fd430c8")


def uid(label: str) -> uuid.UUID:
    return uuid.uuid5(NAMESPACE, label)


PERSONAS = [
    ("amirikhwanfaisal@gmail.com", "Amir Ikhwan Faisal", "admin_sekolah", True),
    ("kaidenadev@gmail.com", "Kaiden-A Dev", "super_admin", True),
    ("kaidenauat@gmail.com", "Kaiden-A UAT", "guru_biasa", True),
    ("aina.rahman@mits.edu.my", "Aina Rahman", "guru_biasa", True),
    ("ahmad.fauzi@mits.edu.my", "Ustaz Ahmad Fauzi", "guru_biasa", True),
    ("farah.diana@mits.edu.my", "Ustazah Farah Diana", "guru_biasa", True),
    ("nyahaktif@mits.edu.my", "Pengguna Nyahaktif", "guru_biasa", False),
]

ROOMS = [
    ("Bilik Seminar 1", "Blok A · Aras 2", 30, True),
    ("Bilik Seminar 2", "Blok A · Aras 2", 30, True),
    ("Bilik Seminar 3", "Blok A · Aras 2", 30, True),
    ("Bilik ICT 1", "Blok B · Aras 1", 24, True),
    ("Bilik ICT 2", "Blok B · Aras 1", 24, True),
    ("Dewan Aljazari", "Blok C · Aras 1", 200, True),
]

# (room, user email, day, start, end, reason)
BOOKINGS = [
    ("Bilik Seminar 1", "amirikhwanfaisal@gmail.com", "today", "09:00", "10:00", "Mesyuarat panitia"),
    ("Bilik Seminar 1", "aina.rahman@mits.edu.my", "today", "10:15", "11:15", "Taklimat ibu bapa"),
    ("Bilik Seminar 1", "kaidenadev@gmail.com", "tomorrow", "14:00", "15:30", "Bengkel guru"),
    ("Bilik Seminar 2", "kaidenauat@gmail.com", "today", "09:00", "10:30", "Kelas tambahan"),
    ("Bilik Seminar 2", "ahmad.fauzi@mits.edu.my", "tomorrow", "11:00", "12:00", "Program hafazan"),
    ("Bilik Seminar 3", "farah.diana@mits.edu.my", "today", "14:00", "15:00", "Mesyuarat kurikulum"),
    ("Bilik Seminar 3", "ahmad.fauzi@mits.edu.my", "tomorrow", "09:00", "10:00", "Sesi bimbingan"),
    ("Bilik ICT 1", "kaidenauat@gmail.com", "today", "10:00", "11:30", "Kelas ICT Tingkatan 1"),
    ("Bilik ICT 1", "aina.rahman@mits.edu.my", "tomorrow", "14:00", "15:00", "Latihan sistem"),
    ("Bilik ICT 2", "amirikhwanfaisal@gmail.com", "today", "15:00", "16:00", "Mesyuarat ICT"),
    ("Bilik ICT 2", "farah.diana@mits.edu.my", "tomorrow", "10:00", "11:00", "Kelas ICT Tingkatan 2"),
    ("Dewan Aljazari", "kaidenadev@gmail.com", "today", "08:00", "10:00", "Perhimpunan pagi"),
    ("Dewan Aljazari", "aina.rahman@mits.edu.my", "tomorrow", "15:00", "17:00", "Latihan acara sekolah"),
]

NEWS = [
    (
        "Naik taraf sistem audio Dewan Aljazari",
        "Naik taraf sistem bunyi telah selesai. Sila laporkan sebarang masalah kepada Encik Roslan.",
        "Facilities",
    ),
    (
        "Jadual solat Jumaat",
        "Semua bilik dilepaskan setiap Jumaat dari 12:30 hingga 14:30 untuk solat Jumaat.",
        "General",
    ),
    (
        "Tarikh peperiksaan akhir tahun",
        "Peperiksaan berlangsung dari 19 hingga 24 Oktober. Permohonan venue akan diutamakan.",
        "Event",
    ),
    (
        "Peringatan tempoh tempahan",
        "Sila batalkan bilik yang tidak digunakan lebih awal supaya pasukan lain boleh merancang.",
        "Booking",
    ),
]


def ensure_user(db, email: str, name: str, roles: str, active: bool) -> User:
    user = db.scalar(select(User).where(User.email == email).limit(1))
    if user is None:
        user = User(zitadel_sub=f"dev-{email}", email=email, name=name, roles=roles, is_active=active)
        db.add(user)
        db.flush()
        return user
    user.name = name
    user.roles = roles
    user.is_active = active
    return user


def ensure_venue(db, name: str, location: str, capacity: int, active: bool) -> Venue:
    venue = db.scalar(select(Venue).where(Venue.name == name).limit(1))
    if venue is None:
        venue = Venue(id=uid(f"dev-venue-{name}"), name=name, location=location, capacity=capacity, active=active)
        db.add(venue)
        db.flush()
        return venue
    venue.location = location
    venue.capacity = capacity
    venue.active = active
    return venue


def ensure_news(db, title: str, description: str, category: str) -> None:
    news_id = uid(f"dev-news-{title}")
    if db.get(News, news_id) is None:
        db.add(News(id=news_id, title=title, description=description, category=category))


def add_booking(
    db,
    venue: Venue,
    user: User,
    day: date,
    start: str,
    end: str,
    reason: str,
) -> Reservation | None:
    start_time = dt_time.fromisoformat(start)
    end_time = dt_time.fromisoformat(end)
    booking_id = uid(f"dev-booking-{venue.id}-{day}-{start}-{user.email}")
    if db.get(Reservation, booking_id) is not None:
        return None
    booking = Reservation(
        id=booking_id,
        venue_id=venue.id,
        user_id=user.id,
        booking_date=day,
        start_time=start_time,
        end_time=end_time,
        reason=reason,
    )
    try:
        with db.begin_nested():
            db.add(booking)
            db.flush()
    except IntegrityError:
        db.expunge(booking)
        print(f"skip overlapping booking: {venue.name} {day} {start}-{end} {user.email}")
        return None
    return booking


def seed_dev(db) -> None:
    settings = get_settings()
    today = datetime.now(ZoneInfo(settings.school_tz)).date()
    tomorrow = today + timedelta(days=1)

    users = {email: ensure_user(db, email, name, roles, active) for email, name, roles, active in PERSONAS}
    venues = {name: ensure_venue(db, name, location, capacity, active) for name, location, capacity, active in ROOMS}
    db.flush()

    for room, email, day_name, start, end, reason in BOOKINGS:
        day = today if day_name == "today" else tomorrow
        add_booking(db, venues[room], users[email], day, start, end, reason)

    for title, description, category in NEWS:
        ensure_news(db, title, description, category)

    # A near-term booking so "Run due reminders" has something to act on.
    now = datetime.now(ZoneInfo(settings.school_tz))
    due_start = (now + timedelta(minutes=10)).replace(second=0, microsecond=0)
    due_end = due_start + timedelta(minutes=30)
    if dt_time(7, 30) <= due_start.time() and due_end.time() <= dt_time(23, 30):
        add_booking(
            db,
            venues["Dewan Aljazari"],
            users["kaidenauat@gmail.com"],
            due_start.date(),
            due_start.strftime("%H:%M"),
            due_end.strftime("%H:%M"),
            "Ujian peringatan e-mel DEV",
        )

    # One unread notification for the bell, attached to a fixed booking (not
    # the near-term one, so the reminder test still has work to do).
    fixed_booking = db.scalar(
        select(Reservation)
        .where(
            Reservation.user_id == users["kaidenauat@gmail.com"].id,
            Reservation.reason == "Kelas tambahan",
        )
        .limit(1)
    )
    if fixed_booking is not None:
        existing = db.scalar(
            select(Notification)
            .where(
                Notification.booking_id == fixed_booking.id,
                Notification.type == "booking_reminder",
            )
            .limit(1)
        )
        if existing is None:
            db.add(
                Notification(
                    user_id=fixed_booking.user_id,
                    booking_id=fixed_booking.id,
                    type="booking_reminder",
                    title="Peringatan tempahan dev",
                    message="Tempahan dev anda akan bermula tidak lama lagi.",
                    scheduled_for=now,
                )
            )

    db.commit()

    print(
        "seeded dev data:"
        f" {len(users)} users,"
        f" {len(venues)} venues,"
        f" {len(BOOKINGS)} fixed bookings,"
        f" {len(NEWS)} news"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed DATABASE_URL_DEV")
    parser.add_argument("--reset", action="store_true", help="truncate dev business tables first")
    args = parser.parse_args()

    settings = get_settings()
    if settings.app_env != "dev":
        raise SystemExit("APP_ENV must be dev to seed the dev database.")
    if not settings.database_url_dev:
        raise SystemExit("DATABASE_URL_DEV is empty.")
    if settings.database_url_dev == settings.database_url:
        raise SystemExit("DATABASE_URL_DEV must not be the production DATABASE_URL.")

    target = database_target(settings.database_url_dev)
    print(f"target dev database: {target['host']}/{target['name']}")

    engine = create_engine(settings.dev_sqlalchemy_url, pool_pre_ping=True, pool_size=2)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    if args.reset:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "TRUNCATE TABLE notifications, sessions, reservations, news, venues, users CASCADE"
                )
            )
        print("truncated dev business tables (time_slots kept)")

    with Session() as db:
        seed_time_slots(db)
        seed_dev(db)

    print("done — dev database only; production untouched.")


if __name__ == "__main__":
    main()

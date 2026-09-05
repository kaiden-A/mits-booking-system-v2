"""Seed dev data: time_slots + venues/users/keys/news/reservations from the mockup.

Idempotent: skips seeding if the venues table already has rows.
Usage: uv run python -m scripts.seed
"""

import sys
import uuid
from datetime import date, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from sqlalchemy import select

from app.config import get_settings
from app.database import SessionLocal, engine
from app.models.news import News
from app.models.reservations import Reservation
from app.models.time_slots import TimeSlot
from app.models.users import User
from app.models.venue_keys import KeyHistory, VenueKey
from app.models.venues import Venue

NAMESPACE = uuid.UUID("6ba7b811-9dad-11d1-80b4-00c04fd430c8")


def uid(label: str) -> uuid.UUID:
    return uuid.uuid5(NAMESPACE, label)


def seed_time_slots(db) -> None:
    settings = get_settings()
    if db.execute(select(TimeSlot).limit(1)).first():
        print("time slots already seeded — skipping")
        return
    open_min = int(settings.venue_open[:2]) * 60 + int(settings.venue_open[3:5])
    close_min = int(settings.venue_close[:2]) * 60 + int(settings.venue_close[3:5])
    slots = [TimeSlot(start_time=time(hour=(m // 60) % 24, minute=m % 60)) for m in range(open_min, close_min + 1, 15)]
    db.add_all(slots)
    db.commit()
    print(f"seeded {len(slots)} time slots ({settings.venue_open} -> {settings.venue_close}, 15-min)")


USERS = [
    ("user-001", "Aina Rahman", "aina.rahman@mits.edu.my"),
    ("user-002", "Ustaz Ahmad Fauzi", "ahmad.fauzi@mits.edu.my"),
    ("user-003", "Ustazah Farah Diana", "farah.diana@mits.edu.my"),
    ("user-014", "Ustaz Hakim Zulkifli", "hakim.z@mits.edu.my"),
    ("user-015", "Ustaz Muhammad Syafiq", "syafiq.m@mits.edu.my"),
    ("user-016", "Ustazah Hana Sufia", "hana.sufia@mits.edu.my"),
    ("user-018", "Ustazah Nur Izzati", "nur.izzati@mits.edu.my"),
    ("user-022", "Encik Farid Ismail", "farid.ismail@mits.edu.my"),
    ("user-023", "Encik Roslan Abdullah", "roslan.a@mits.edu.my"),
    ("user-024", "Puan Zainab Omar", "zainab.omar@mits.edu.my"),
]

VENUES = [
    ("venue-001", "Dewan Al-Farabi", "Block A · Level 1", 180, True),
    ("venue-002", "Makmal Komputer", "Block B · Level 2", 36, True),
    ("venue-003", "Bilik Seminar 1", "Block A · Level 2", 24, True),
    ("venue-004", "Bilik Seminar 2", "Block A · Level 2", 24, True),
    ("venue-005", "Makmal Sains", "Block B · Level 1", 32, True),
    ("venue-006", "Bilik Kuliah Al-Ghazali", "Block C · Level 1", 40, True),
    ("venue-007", "Perpustakaan", "Block C · Level 2", 50, True),
    ("venue-008", "Surau Utama", "Blok D", 120, True),
    ("venue-009", "Studio Kreatif", "Block C · Level 1", 20, False),
]

KEYS = [
    ("venue-001", "available", None),
    ("venue-002", "checked_out", "user-014"),
    ("venue-003", "available", None),
    ("venue-004", "available", None),
    ("venue-005", "checked_out", "user-018"),
    ("venue-006", "available", None),
    ("venue-007", "available", None),
    ("venue-009", "available", None),
]

# (venue, user, date, start, end, reason)
RESERVATIONS = [
    ("venue-004", "user-018", "2026-09-03", "15:00", "16:00", "Student leadership session"),
    ("venue-001", "user-022", "2026-09-03", "09:00", "11:00", "Graduation rehearsal"),
    ("venue-002", "user-015", "2026-09-02", "10:00", "11:30", "ICT assessment"),
    ("venue-003", "user-001", "2026-09-02", "14:30", "15:30", "Parent-teacher coordination"),
    ("venue-005", "user-014", "2026-09-01", "09:30", "11:00", "Lab safety briefing"),
    ("venue-007", "user-024", "2026-08-31", "10:00", "12:00", "New intake registration"),
    ("venue-006", "user-016", "2026-08-31", "14:00", "15:00", "Tahfiz placement test"),
    ("venue-001", "user-002", "2026-09-04", "07:30", "08:30", "Morning assembly & tazkirah"),
    ("venue-007", "user-003", "2026-09-04", "08:00", "10:00", "Reading programme"),
    ("venue-002", "user-015", "2026-09-04", "08:45", "10:15", "ICT Form 2 practical class"),
    ("venue-003", "user-018", "2026-09-04", "09:00", "10:30", "Staff jadual meeting"),
    ("venue-005", "user-014", "2026-09-04", "10:30", "12:00", "Chemistry practical"),
    ("venue-001", "user-016", "2026-09-04", "15:00", "16:15", "Tahfiz revision programme"),
    ("venue-006", "user-002", "2026-09-04", "16:30", "18:00", "Surah revision class"),
    ("venue-001", "user-022", "2026-09-05", "08:00", "10:00", "Jawatankuasa meeting"),
    ("venue-002", "user-015", "2026-09-05", "10:15", "11:45", "ICT Form 1 practical class"),
    ("venue-004", "user-018", "2026-09-05", "14:00", "15:30", "Exam planning committee"),
    ("venue-003", "user-016", "2026-09-06", "09:00", "11:00", "Hafazan assessment preparation"),
    ("venue-001", "user-002", "2026-09-07", "07:30", "08:30", "Morning assembly & tazkirah"),
    ("venue-002", "user-015", "2026-09-07", "09:00", "10:30", "ICT Form 3 practical class"),
    ("venue-007", "user-024", "2026-09-07", "10:00", "12:00", "Library orientation week"),
    ("venue-005", "user-014", "2026-09-07", "11:00", "12:30", "Physics practical"),
    ("venue-004", "user-003", "2026-09-07", "09:30", "11:00", "English department meeting"),
    ("venue-006", "user-018", "2026-09-07", "14:00", "15:00", "Tahfiz class 5B"),
    ("venue-001", "user-022", "2026-09-07", "15:30", "17:30", "School concert rehearsal"),
    ("venue-001", "user-002", "2026-09-08", "07:30", "08:30", "Morning assembly & tazkirah"),
    ("venue-003", "user-001", "2026-09-08", "09:00", "10:15", "Weekly department meeting"),
    ("venue-005", "user-003", "2026-09-08", "09:00", "10:30", "Biology practical"),
    ("venue-004", "user-018", "2026-09-08", "11:00", "12:30", "Administration staff meeting"),
    ("venue-002", "user-014", "2026-09-08", "14:00", "15:30", "ICT practical class"),
    ("venue-007", "user-016", "2026-09-08", "14:30", "16:00", "Hafazan study circle"),
    ("venue-001", "user-022", "2026-09-09", "11:00", "12:30", "Parent briefing"),
    ("venue-002", "user-015", "2026-09-09", "08:45", "10:15", "ICT Form 2 practical class"),
    ("venue-003", "user-001", "2026-09-09", "14:00", "15:30", "Staff welfare committee"),
    ("venue-005", "user-014", "2026-09-09", "10:30", "12:00", "Chemistry practical"),
    ("venue-006", "user-003", "2026-09-09", "15:30", "17:00", "Academic writing class"),
    ("venue-001", "user-002", "2026-09-10", "07:30", "08:30", "Morning assembly & tazkirah"),
    ("venue-002", "user-015", "2026-09-10", "09:00", "10:30", "ICT Form 1 practical class"),
    ("venue-004", "user-018", "2026-09-10", "10:45", "12:15", "Exam paper vetting"),
    ("venue-007", "user-024", "2026-09-10", "14:00", "16:00", "Staff reading circle"),
    ("venue-003", "user-001", "2026-09-11", "10:00", "11:15", "Curriculum planning"),
    ("venue-005", "user-014", "2026-09-11", "08:30", "10:00", "Science project supervision"),
    ("venue-006", "user-016", "2026-09-11", "11:30", "12:30", "Tahfiz class 4A"),
    ("venue-001", "user-022", "2026-09-11", "15:00", "16:30", "Student awards rehearsal"),
]

NEWS = [
    ("Dewan Al-Farabi audio upgrade", "The sound system upgrade is complete. Please report any feedback or volume issues to Encik Roslan.", "Facilities"),
    ("Friday prayer schedule", "All rooms are released every Friday from 12:30 to 14:30 for Jumaat prayer. Booking requests in that window will be declined.", "General"),
    ("Year-end exam dates announced", "Exams run from 19 to 24 October. Venue requests for exam use will be prioritised from next week.", "Event"),
    ("Makmal Komputer upgrade", "New systems arrive on Monday. ICT practical classes continue as scheduled; please report any issues to the technician.", "Facilities"),
    ("Booking window reminder", "Please cancel unused rooms early so other teams can plan around them.", "Booking"),
]

KEY_HISTORY = [
    ("venue-004", "user-018", "2026-09-03 09:00", "2026-09-03 12:00"),
    ("venue-001", "user-022", "2026-09-02 13:00", "2026-09-02 16:30"),
    ("venue-005", "user-014", "2026-09-02 08:00", "2026-09-02 12:30"),
    ("venue-007", "user-024", "2026-08-31 09:15", "2026-08-31 13:00"),
    ("venue-006", "user-016", "2026-09-01 13:30", "2026-09-01 17:00"),
]


def parse_date(value: str):
    return date.fromisoformat(value)


def parse_dt(value: str):
    return date.fromisoformat(value[:10])


def parse_time(value: str):
    return time.fromisoformat(value)


def seed(db) -> None:
    if db.execute(select(Venue.id).limit(1)).first():
        print("venues already seeded — skipping")
        return

    users = {label: User(zitadel_sub=f"seed-{label}", name=name, email=email, roles="guru_biasa") for label, name, email in USERS}
    db.add_all(users.values())

    venues = {
        label: Venue(id=uid(label), name=name, location=location, capacity=capacity, active=active)
        for label, name, location, capacity, active in VENUES
    }
    db.add_all(venues.values())
    db.flush()

    for venue_label, status, holder_label in KEYS:
        db.add(
            VenueKey(
                id=uid(f"key-{venue_label}"),
                venue_id=venues[venue_label].id,
                status=status,
                current_user_id=users[holder_label].id if holder_label else None,
                taken_at=None,
            )
        )

    reservations = [
        Reservation(
            id=uid(f"booking-{venue_label}-{day}-{start}-{user_label}"),
            venue_id=venues[venue_label].id,
            user_id=users[user_label].id,
            booking_date=parse_date(day),
            start_time=parse_time(start),
            end_time=parse_time(end),
            reason=reason,
        )
        for venue_label, user_label, day, start, end, reason in RESERVATIONS
    ]

    for venue_label, user_label, taken, returned in KEY_HISTORY:
        db.add(
            KeyHistory(
                id=uid(f"key-history-{venue_label}-{taken}"),
                venue_id=venues[venue_label].id,
                user_id=users[user_label].id,
                taken_at=parse_dt(taken),
                returned_at=parse_dt(returned),
            )
        )

    news = [News(id=uid(f"news-{title}"), title=title, description=description, category=category) for title, description, category in NEWS]

    db.add_all(reservations + news)
    db.commit()
    print(f"seeded {len(users)} users, {len(venues)} venues, {len(KEYS)} keys, {len(reservations)} reservations, {len(news)} news, {len(KEY_HISTORY)} key history rows")


if __name__ == "__main__":
    with engine.connect() as conn:
        seed_time_slots(SessionLocal())
    with SessionLocal() as db:
        seed(db)
import logging
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import UserPrincipal, require_admin
from app.models.news import News
from app.models.reservations import Reservation
from app.models.users import User
from app.models.venues import Venue
from app.schemas.admin import AdminOverviewOut
from app.schemas.news import NewsCreatedOut, NewsIn, NewsOut
from app.schemas.reservations import AdminReservationOut, MassBookingIn, MassBookingResult
from app.schemas.users import UserOut, UserStatusIn
from app.schemas.venues import VenueCreateIn, VenueOut, VenueStatusIn
from app.services import availability, bookings, notifications
from app.services.users import set_user_active
from app.services.venues import get_venue, list_venues
from app.services import users as users_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _admin_reservation_out(res: Reservation, venue: Venue, user: User, today) -> dict[str, Any]:
    out = users_service.reservation_to_out(res, venue.name, venue.location, today)
    out.update({"user_id": user.id, "user_name": user.name, "user_email": user.email})
    return out


@router.get("/overview", response_model=AdminOverviewOut)
def overview(
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    today = availability.today_myt(db)
    total_bookings = db.execute(select(func.count(Reservation.id))).scalar_one()
    active_venues = db.execute(select(func.count(Venue.id)).where(Venue.active.is_(True))).scalar_one()

    today_rows = db.execute(
        select(Reservation, Venue, User)
        .join(Venue, Venue.id == Reservation.venue_id)
        .join(User, User.id == Reservation.user_id)
        .where(Reservation.booking_date == today)
        .order_by(Reservation.start_time)
        .limit(5)
    ).all()
    today_count = db.execute(
        select(func.count(Reservation.id)).where(Reservation.booking_date == today)
    ).scalar_one()

    return {
        "total_bookings": total_bookings,
        "active_venues": active_venues,
        "today_count": today_count,
        "today_bookings": [_admin_reservation_out(res, venue, user, today) for res, venue, user in today_rows],
        "venues": list_venues(db),
    }


@router.get("/bookings", response_model=list[AdminReservationOut])
def bookings_list(
    status_filter: str = "all",
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    today = availability.today_myt(db)
    stmt = (
        select(Reservation, Venue, User)
        .join(Venue, Venue.id == Reservation.venue_id)
        .join(User, User.id == Reservation.user_id)
    )
    if status_filter == "active":
        stmt = stmt.where(Reservation.booking_date >= today)
    elif status_filter == "completed":
        stmt = stmt.where(Reservation.booking_date < today)
    stmt = stmt.order_by(Reservation.booking_date.desc(), Reservation.start_time)
    rows = db.execute(stmt).all()
    return [_admin_reservation_out(res, venue, user, today) for res, venue, user in rows]


@router.delete("/bookings/{reservation_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_booking(
    reservation_id,
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    bookings.delete_reservation(db, reservation_id, admin.user.id, is_admin=True)


@router.post("/mass-booking", response_model=MassBookingResult, status_code=status.HTTP_201_CREATED)
def mass_booking(
    payload: MassBookingIn,
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    venue = db.get(Venue, payload.venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail="Ruang tidak ditemui.")
    target_user = db.get(User, payload.user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemui.")
    return bookings.mass_book(
        db, venue, target_user.id, payload.date_begin, payload.date_end, payload.duration_min, payload.reason
    )


@router.post("/venues", response_model=VenueOut, status_code=status.HTTP_201_CREATED)
def create_venue(
    payload: VenueCreateIn,
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    venue = Venue(name=payload.name, location=payload.location, capacity=payload.capacity)
    db.add(venue)
    db.commit()
    return {
        "id": venue.id,
        "name": venue.name,
        "location": venue.location,
        "capacity": venue.capacity,
        "active": venue.active,
    }


@router.patch("/venues/{venue_id}", response_model=VenueOut)
def update_venue_status(
    venue_id,
    payload: VenueStatusIn,
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    venue = get_venue(db, venue_id)
    venue.active = payload.active
    db.commit()
    db.refresh(venue)
    return {
        "id": venue.id,
        "name": venue.name,
        "location": venue.location,
        "capacity": venue.capacity,
        "active": venue.active,
    }


@router.get("/users", response_model=list[UserOut])
def admin_users(
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    return users_service.list_users(db)


@router.patch("/users/{user_id}", response_model=UserOut)
def admin_update_user(
    user_id,
    payload: UserStatusIn,
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    updated = set_user_active(db, user_id, payload.is_active)
    user = db.get(User, user_id)
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "roles": [r for r in user.roles.split(",") if r],
        "is_active": user.is_active,
    }


@router.get("/news", response_model=list[NewsOut])
def list_news(
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    rows = db.scalars(select(News).order_by(News.created_at.desc())).all()
    return [
        {"id": n.id, "title": n.title, "description": n.description, "category": n.category, "created_at": n.created_at}
        for n in rows
    ]


@router.post("/news", response_model=NewsCreatedOut, status_code=status.HTTP_201_CREATED)
def create_news(
    payload: NewsIn,
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    if payload.category not in ("Booking", "Facilities", "General", "Event"):
        raise HTTPException(status_code=400, detail="Kategori notis tidak sah.")
    news = News(title=payload.title, description=payload.description, category=payload.category)
    db.add(news)
    db.commit()
    db.refresh(news)

    emailed_count = 0
    try:
        emailed_count = notifications.broadcast_announcement(
            db, news.title, news.description, news.category
        )
    except Exception:
        logger.exception("announcement email broadcast failed for news %s", news.id)

    return {
        "id": news.id,
        "title": news.title,
        "description": news.description,
        "category": news.category,
        "created_at": news.created_at,
        "emailed_count": emailed_count,
    }


@router.delete("/news/{news_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_news(
    news_id,
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    news = db.get(News, news_id)
    if not news:
        raise HTTPException(status_code=404, detail="Notis tidak ditemui.")
    db.delete(news)
    db.commit()
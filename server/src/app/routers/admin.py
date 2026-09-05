from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import UserPrincipal, require_admin
from app.models.news import News
from app.models.reservations import Reservation
from app.models.users import User
from app.models.venue_keys import KeyHistory, VenueKey
from app.models.venues import Venue
from app.schemas.admin import AdminOverviewOut
from app.schemas.keys import AdminKeysOut, KeyHistoryOut
from app.schemas.news import NewsIn, NewsOut
from app.schemas.reservations import AdminReservationOut, MassBookingIn, MassBookingResult
from app.schemas.users import UserOut, UserStatusIn
from app.schemas.venues import VenueCreateIn, VenueOut, VenueStatusIn
from app.services import availability, bookings
from app.services.users import set_user_active
from app.services.venues import list_venues
from app.services import users as users_service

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
    keys_available = db.execute(
        select(func.count(VenueKey.id)).where(VenueKey.status == "available")
    ).scalar_one()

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

    recent = db.execute(
        select(KeyHistory, Venue.name, User.name)
        .join(Venue, Venue.id == KeyHistory.venue_id)
        .join(User, User.id == KeyHistory.user_id)
        .order_by(KeyHistory.returned_at.desc())
        .limit(10)
    ).all()

    return {
        "total_bookings": total_bookings,
        "active_venues": active_venues,
        "keys_available": keys_available,
        "today_count": today_count,
        "today_bookings": [_admin_reservation_out(res, venue, user, today) for res, venue, user in today_rows],
        "venues": list_venues(db),
        "recent_returns": [
            {
                "id": h.id,
                "venue": venue_name,
                "holder": holder_name,
                "taken_at": h.taken_at,
                "returned_at": h.returned_at,
            }
            for h, venue_name, holder_name in recent
        ],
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
        raise HTTPException(status_code=404, detail="Venue not found")
    target_user = db.get(User, payload.user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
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
    db.flush()
    db.add(VenueKey(venue_id=venue.id))
    db.commit()
    return {
        "id": venue.id,
        "name": venue.name,
        "location": venue.location,
        "capacity": venue.capacity,
        "active": venue.active,
        "key_status": "available",
        "key_holder": None,
    }


@router.patch("/venues/{venue_id}", response_model=VenueOut)
def update_venue_status(
    venue_id,
    payload: VenueStatusIn,
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail="Venue not found")
    venue.active = payload.active
    db.commit()
    db.refresh(venue)
    for item in list_venues(db):
        if item["id"] == venue_id:
            return item
    raise HTTPException(status_code=404, detail="Venue not found")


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


@router.get("/keys", response_model=AdminKeysOut)
def admin_keys(
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    total = db.execute(select(func.count(VenueKey.id))).scalar_one()
    available = db.execute(select(func.count(VenueKey.id)).where(VenueKey.status == "available")).scalar_one()

    key_rows = db.execute(
        select(VenueKey, Venue.name, User.name)
        .join(Venue, Venue.id == VenueKey.venue_id)
        .outerjoin(User, User.id == VenueKey.current_user_id)
        .order_by(Venue.name)
    ).all()

    history_rows = db.execute(
        select(KeyHistory, Venue.name, User.name)
        .join(Venue, Venue.id == KeyHistory.venue_id)
        .join(User, User.id == KeyHistory.user_id)
        .order_by(KeyHistory.returned_at.desc())
        .limit(50)
    ).all()

    return {
        "stats": {"total": total, "available": available, "checked_out": total - available},
        "keys": [
            {
                "id": key.id,
                "venue_id": key.venue_id,
                "venue_name": venue_name,
                "status": key.status,
                "holder": holder_name,
                "taken_at": key.taken_at,
            }
            for key, venue_name, holder_name in key_rows
        ],
        "history": [
            {
                "id": h.id,
                "venue": venue_name,
                "holder": holder_name,
                "taken_at": h.taken_at,
                "returned_at": h.returned_at,
            }
            for h, venue_name, holder_name in history_rows
        ],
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


@router.post("/news", response_model=NewsOut, status_code=status.HTTP_201_CREATED)
def create_news(
    payload: NewsIn,
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    if payload.category not in ("Booking", "Facilities", "General", "Event"):
        raise HTTPException(status_code=400, detail="Invalid category")
    news = News(title=payload.title, description=payload.description, category=payload.category)
    db.add(news)
    db.commit()
    db.refresh(news)
    return {"id": news.id, "title": news.title, "description": news.description, "category": news.category, "created_at": news.created_at}


@router.delete("/news/{news_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_news(
    news_id,
    db: Annotated[Session, Depends(get_db)] = None,
    admin: Annotated[UserPrincipal, Depends(require_admin)] = None,
):
    news = db.get(News, news_id)
    if not news:
        raise HTTPException(status_code=404, detail="Notice not found")
    db.delete(news)
    db.commit()
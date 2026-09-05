from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import UserPrincipal, get_optional_user
from app.models.reservations import Reservation
from app.schemas.reservations import AvailabilitySlotOut, DaySegmentOut
from app.schemas.venues import VenueOut
from app.services import availability
from app.services.venues import get_venue, list_venues

router = APIRouter(prefix="/api/venues", tags=["venues"])


@router.get("/campus/today")
def campus_today(db: Annotated[Session, Depends(get_db)] = None):
    today = availability.today_myt(db)
    count = db.execute(
        select(func.count(Reservation.id)).where(Reservation.booking_date == today)
    ).scalar_one()
    return {"bookings": count, "date": today.isoformat()}


@router.get("", response_model=list[VenueOut])
def venues(
    active_only: Annotated[bool, Query(alias="activeOnly")] = False,
    db: Annotated[Session, Depends(get_db)] = None,
):
    return list_venues(db, active_only=active_only)


@router.get("/{venue_id}/availability", response_model=list[AvailabilitySlotOut])
def availability_slots(
    venue_id,
    date: str,
    duration_min: Annotated[int, Query(alias="durationMin")] = 60,
    db: Annotated[Session, Depends(get_db)] = None,
    user: Annotated[UserPrincipal | None, Depends(get_optional_user)] = None,
):
    venue = get_venue(db, venue_id)
    target = availability.parse_date(date)
    current_user_id = user.user.id if user else None
    return availability.list_availability(db, venue, target, duration_min, current_user_id)


@router.get("/{venue_id}/day", response_model=list[DaySegmentOut])
def day_lane(
    venue_id,
    date: str,
    db: Annotated[Session, Depends(get_db)] = None,
    user: Annotated[UserPrincipal | None, Depends(get_optional_user)] = None,
):
    venue = get_venue(db, venue_id)
    target = availability.parse_date(date)
    current_user_id = user.user.id if user else None
    return availability.day_lane(db, venue, target, current_user_id)
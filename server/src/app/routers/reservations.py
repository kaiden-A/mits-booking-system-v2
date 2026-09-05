from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import UserPrincipal, get_current_user
from app.models.reservations import Reservation
from app.models.venues import Venue
from app.schemas.reservations import (
    CreateReservationIn,
    CreateReservationResult,
    ReservationOut,
)
from app.services import availability, bookings
from app.services.users import reservation_to_out
from app.services.venues import get_venue

router = APIRouter(prefix="/api", tags=["reservations"])


@router.get("/me/bookings", response_model=list[ReservationOut])
def my_bookings(
    db: Annotated[Session, Depends(get_db)] = None,
    user: Annotated[UserPrincipal, Depends(get_current_user)] = None,
):
    today = availability.today_myt(db)
    rows = db.execute(
        select(Reservation, Venue)
        .join(Venue, Venue.id == Reservation.venue_id)
        .where(Reservation.user_id == user.user.id)
        .order_by(Reservation.booking_date, Reservation.start_time)
    ).all()
    return [
        reservation_to_out(res, venue.name, venue.location, today)
        for res, venue in rows
    ]


@router.post("/reservations", response_model=CreateReservationResult, status_code=status.HTTP_201_CREATED)
def create_reservations(
    payload: CreateReservationIn,
    db: Annotated[Session, Depends(get_db)] = None,
    user: Annotated[UserPrincipal, Depends(get_current_user)] = None,
):
    venue = get_venue(db, payload.venue_id)
    return bookings.create_reservations(
        db, venue, payload.date, payload.start_times, payload.duration_min, payload.reason, user.user.id
    )


@router.delete("/reservations/{reservation_id}", status_code=status.HTTP_204_NO_CONTENT)
def cancel_reservation(
    reservation_id,
    db: Annotated[Session, Depends(get_db)] = None,
    user: Annotated[UserPrincipal, Depends(get_current_user)] = None,
):
    bookings.delete_reservation(db, reservation_id, user.user.id, is_admin=user.is_admin)
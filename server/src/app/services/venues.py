from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.users import User
from app.models.venue_keys import VenueKey
from app.models.venues import Venue


def list_venues(db: Session, active_only: bool = False) -> list[dict[str, Any]]:
    stmt = select(Venue, VenueKey.status, User.name).outerjoin(VenueKey, VenueKey.venue_id == Venue.id).outerjoin(
        User, User.id == VenueKey.current_user_id
    )
    if active_only:
        stmt = stmt.where(Venue.active.is_(True))
    stmt = stmt.order_by(Venue.name)
    rows = db.execute(stmt).all()
    return [
        {
            "id": v.id,
            "name": v.name,
            "location": v.location,
            "capacity": v.capacity,
            "active": v.active,
            "key_status": key_status,
            "key_holder": holder_name,
        }
        for v, key_status, holder_name in rows
    ]


def get_venue(db: Session, venue_id) -> Venue:
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail="Venue not found")
    return venue
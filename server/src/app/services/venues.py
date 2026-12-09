from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.venues import Venue


def list_venues(db: Session, active_only: bool = False) -> list[dict[str, Any]]:
    stmt = select(Venue)
    if active_only:
        stmt = stmt.where(Venue.active.is_(True))
    stmt = stmt.order_by(Venue.name)
    venues = db.scalars(stmt).all()
    return [
        {
            "id": v.id,
            "name": v.name,
            "location": v.location,
            "capacity": v.capacity,
            "active": v.active,
        }
        for v in venues
    ]


def get_venue(db: Session, venue_id) -> Venue:
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=404, detail="Ruang tidak ditemui.")
    return venue
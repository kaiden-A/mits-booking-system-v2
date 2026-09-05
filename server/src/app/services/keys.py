from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.users import User
from app.models.venue_keys import KeyHistory, VenueKey
from app.models.venues import Venue


def take_key(db: Session, venue_id, user_id) -> dict[str, Any]:
    result = db.execute(
        update(VenueKey)
        .where(VenueKey.venue_id == venue_id, VenueKey.status == "available")
        .values(status="checked_out", current_user_id=user_id, taken_at=func_now())
    )
    if result.rowcount == 1:
        db.commit()
        return {"success": True, "msg": "Key checked out"}

    key = db.execute(select(VenueKey).where(VenueKey.venue_id == venue_id)).scalar_one_or_none()
    if not key:
        raise HTTPException(status_code=404, detail="Key does not exist")
    holder = db.get(User, key.current_user_id) if key.current_user_id else None
    raise HTTPException(status_code=409, detail=f"{holder.name if holder else 'Someone'} hasn't returned this key yet")


def return_key(db: Session, venue_id, user_id) -> dict[str, Any]:
    key = db.execute(select(VenueKey).where(VenueKey.venue_id == venue_id)).scalar_one_or_none()
    if not key:
        raise HTTPException(status_code=404, detail="Key does not exist")
    if key.status != "checked_out":
        raise HTTPException(status_code=409, detail="Key must be checked out first")
    if key.current_user_id != user_id:
        holder = db.get(User, key.current_user_id) if key.current_user_id else None
        raise HTTPException(status_code=403, detail=f"{holder.name if holder else 'The holder'} has not returned this key")

    db.add(
        KeyHistory(
            venue_id=venue_id,
            user_id=user_id,
            taken_at=key.taken_at,
            returned_at=func_now(),
        )
    )
    db.execute(
        update(VenueKey)
        .where(VenueKey.id == key.id)
        .values(status="available", current_user_id=None, taken_at=None)
    )
    db.commit()
    return {"success": True, "msg": "Key returned"}
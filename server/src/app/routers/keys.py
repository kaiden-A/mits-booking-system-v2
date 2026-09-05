from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import UserPrincipal, get_current_user
from app.models.users import User
from app.models.venue_keys import VenueKey
from app.models.venues import Venue
from app.schemas.keys import UserKeyOut
from app.services.keys import return_key, take_key

router = APIRouter(prefix="/api/keys", tags=["keys"])


@router.get("", response_model=list[UserKeyOut])
def my_keys(
    db: Annotated[Session, Depends(get_db)] = None,
    user: Annotated[UserPrincipal, Depends(get_current_user)] = None,
):
    rows = db.execute(
        select(VenueKey, Venue.name, User.name)
        .join(Venue, Venue.id == VenueKey.venue_id)
        .outerjoin(User, User.id == VenueKey.current_user_id)
        .order_by(Venue.name)
    ).all()
    return [
        {
            "id": key.id,
            "venue_id": key.venue_id,
            "venue_name": venue_name,
            "status": key.status,
            "holder": holder_name,
            "taken_at": key.taken_at,
        }
        for key, venue_name, holder_name in rows
    ]


@router.post("/{venue_id}/take")
def take(venue_id, db: Annotated[Session, Depends(get_db)] = None, user: Annotated[UserPrincipal, Depends(get_current_user)] = None):
    return take_key(db, venue_id, user.user.id)


@router.post("/{venue_id}/return")
def give_back(venue_id, db: Annotated[Session, Depends(get_db)] = None, user: Annotated[UserPrincipal, Depends(get_current_user)] = None):
    return return_key(db, venue_id, user.user.id)
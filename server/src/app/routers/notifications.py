from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import UserPrincipal, get_current_user
from app.schemas.notifications import NotificationsOut
from app.services import notifications

router = APIRouter(prefix="/api/me/notifications", tags=["notifications"])


@router.get("", response_model=NotificationsOut)
def my_notifications(
    db: Annotated[Session, Depends(get_db)] = None,
    user: Annotated[UserPrincipal, Depends(get_current_user)] = None,
):
    items = notifications.list_for_user(db, user.user.id)
    unread = notifications.unread_count(db, user.user.id)
    return {"items": items, "unread": unread}


@router.post("/{notification_id}/read")
def read_notification(
    notification_id,
    db: Annotated[Session, Depends(get_db)] = None,
    user: Annotated[UserPrincipal, Depends(get_current_user)] = None,
):
    notifications.mark_read(db, user.user.id, notification_id)
    return {"success": True}


@router.post("/read-all")
def read_all_notifications(
    db: Annotated[Session, Depends(get_db)] = None,
    user: Annotated[UserPrincipal, Depends(get_current_user)] = None,
):
    notifications.mark_all_read(db, user.user.id)
    return {"success": True}
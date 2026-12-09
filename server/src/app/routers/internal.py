from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.services import notifications

router = APIRouter(prefix="/internal", tags=["internal"])


def require_internal_secret(x_internal_secret: Annotated[str | None, Header()] = None) -> None:
    if x_internal_secret != get_settings().internal_secret:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")


@router.post("/notifications/due")
def notifications_due(
    db: Annotated[Session, Depends(get_db)] = None,
    _: None = Depends(require_internal_secret),
):
    return notifications.compute_due(db)
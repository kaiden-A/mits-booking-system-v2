from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import UserPrincipal, get_current_user
from app.schemas.users import MeOut

router = APIRouter(prefix="/api/me", tags=["me"])


@router.get("", response_model=MeOut)
def me(user: Annotated[UserPrincipal, Depends(get_current_user)] = None):
    return {
        "id": user.user.id,
        "sub": user.sub,
        "name": user.name,
        "email": user.email,
        "roles": user.roles,
        "is_active": user.user.is_active,
    }
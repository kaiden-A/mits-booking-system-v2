from typing import Annotated

import httpx
from fastapi import Depends, HTTPException, Request, status
from pydantic import BaseModel, PrivateAttr
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.models.users import User
from app.services import sessions
from app.services.dev_mode import is_dev_request
from app.services.zitadel import ZitadelClient


class UserPrincipal(BaseModel):
    sub: str
    name: str
    email: str
    roles: list[str]
    _user: User | None = PrivateAttr(default=None)

    @property
    def is_admin(self) -> bool:
        return bool(set(self.roles) & set(get_settings().admin_roles))

    @property
    def user(self) -> User:
        return self._user


def _principal(user: User) -> UserPrincipal:
    principal = UserPrincipal(
        sub=user.zitadel_sub,
        name=user.name,
        email=user.email,
        roles=sessions.user_roles(user),
    )
    principal._user = user
    return principal


def current_user(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User | None:
    token = request.cookies.get(settings.session_cookie_name)
    return sessions.session_user(
        db,
        token,
        settings=settings,
        rolling=not is_dev_request(request, settings),
    )


def get_current_user(user: User | None = Depends(current_user)) -> UserPrincipal:
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sila log masuk untuk meneruskan.")
    return _principal(user)


def get_optional_user(user: User | None = Depends(current_user)) -> UserPrincipal | None:
    return _principal(user) if user is not None else None


def require_admin(user: UserPrincipal = Depends(get_current_user)) -> UserPrincipal:
    if not user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Peranan pentadbir diperlukan.")
    return user


def get_zitadel(settings: Settings = Depends(get_settings)):
    http = httpx.Client(timeout=10.0)
    try:
        yield ZitadelClient(
            issuer=settings.issuer,
            client_id=settings.zitadel_client_id,
            http=http,
            project_id=settings.zitadel_project_id,
            org_id=settings.zitadel_org_id,
        )
    finally:
        http.close()

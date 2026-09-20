import time
from typing import Annotated, Any

import httpx
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKSet, get_unverified_header
from pydantic import BaseModel, PrivateAttr
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.users import User
from app.services.users import upsert_user

JWKS_CACHE: dict = {"keys": None, "fetched_at": 0.0}
JWKS_TTL = 300  # seconds

DISCOVERY_CACHE: dict = {"doc": None, "fetched_at": 0.0}
DISCOVERY_TTL = 3600  # seconds

USERINFO_CACHE: dict[str, dict] = {}
USERINFO_TTL = 900  # seconds

bearer_scheme = HTTPBearer(auto_error=False)


def _get_discovery() -> dict:
    settings = get_settings()
    now = time.time()
    cached = DISCOVERY_CACHE["doc"]
    if cached is not None and now - DISCOVERY_CACHE["fetched_at"] < DISCOVERY_TTL:
        return cached
    resp = httpx.get(f"{settings.issuer}/.well-known/openid-configuration", timeout=10)
    resp.raise_for_status()
    doc = resp.json()
    DISCOVERY_CACHE["doc"] = doc
    DISCOVERY_CACHE["fetched_at"] = now
    return doc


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


def _fetch_jwks() -> dict:
    now = time.time()
    cached = JWKS_CACHE["keys"]
    if cached is not None and now - JWKS_CACHE["fetched_at"] < JWKS_TTL:
        return cached
    discovery = _get_discovery()
    resp = httpx.get(discovery["jwks_uri"], timeout=10)
    resp.raise_for_status()
    data = resp.json()
    JWKS_CACHE["keys"] = data
    JWKS_CACHE["fetched_at"] = now
    return data


def _resolve_signing_key(jwks: PyJWKSet, token: str):
    header = get_unverified_header(token)
    kid = header.get("kid")
    if kid:
        for key in jwks:
            if key.key_id == kid:
                return key
        raise jwt.InvalidTokenError(f"No key in JWKS matches kid {kid!r}")
    return next(iter(jwks))


def _extract_roles(claims: dict) -> list[str]:
    roles: set[str] = set()
    for claim_name in ("urn:zitadel:iam:org:project:roles", "urn:zitadel:iam:org:roles"):
        mappings = claims.get(claim_name) or {}
        for role, mapping in mappings.items():
            if isinstance(mapping, dict) and mapping:
                roles.add(role)
    return sorted(roles)


def _get_userinfo(access_token: str, sub: str) -> dict:
    cached = USERINFO_CACHE.get(sub)
    if cached and time.time() - cached["fetched_at"] < USERINFO_TTL:
        return cached["data"]
    discovery = _get_discovery()
    resp = httpx.get(
        discovery["userinfo_endpoint"],
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=10,
    )
    if resp.status_code >= 400:
        return {}
    data = resp.json()
    USERINFO_CACHE[sub] = {"data": data, "fetched_at": time.time()}
    return data


def verify_token(token: str) -> dict:
    settings = get_settings()
    jwks = PyJWKSet.from_dict(_fetch_jwks())
    payload = jwt.decode(
        token,
        _resolve_signing_key(jwks, token),
        algorithms=["RS256", "RS384", "RS512", "ES256", "ES384", "ES512", "EdDSA"],
        issuer=settings.issuer,
        audience=settings.zitadel_audience,
        options={"verify_exp": True},
    )
    return payload


def _principal_from_payload(payload: dict, db: Session, token: str, required: bool = True) -> UserPrincipal:
    settings = get_settings()
    roles = _extract_roles(payload)
    if required and not (set(roles) & set(settings.zitadel_required_role)):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Missing required role")

    sub = payload.get("sub") or ""
    name = payload.get("name") or payload.get("preferred_username") or ""
    email = payload.get("email") or ""
    email_verified = payload.get("email_verified")

    if not name or not email:
        info = _get_userinfo(token, sub)
        name = name or info.get("name") or info.get("preferred_username") or ""
        email = email or info.get("email") or ""
        if email_verified is None:
            email_verified = info.get("email_verified")

    user = upsert_user(db, sub, name, email, roles, email_verified=email_verified)
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account deactivated")

    principal = UserPrincipal(sub=sub, name=name, email=email, roles=roles)
    principal._user = user
    return principal


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> UserPrincipal:
    if credentials is None or not credentials.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token")
    try:
        payload = verify_token(credentials.credentials)
        return _principal_from_payload(payload, db, credentials.credentials)
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=f"Invalid token: {exc}") from exc


def get_optional_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> UserPrincipal | None:
    if credentials is None or not credentials.credentials:
        return None
    try:
        payload = verify_token(credentials.credentials)
        return _principal_from_payload(payload, db, credentials.credentials)
    except jwt.InvalidTokenError:
        return None
    except HTTPException:
        return None


def require_admin(user: Annotated[UserPrincipal, Depends(get_current_user)]) -> UserPrincipal:
    if not user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role required")
    return user
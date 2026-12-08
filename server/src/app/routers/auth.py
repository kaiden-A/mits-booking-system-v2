import hmac
import logging
import time
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.dependencies import UserPrincipal, get_current_user, get_zitadel
from app.schemas.users import MeOut
from app.services import security, sessions
from app.services.dev_mode import DEV_COOKIE
from app.services.users import upsert_user
from app.services.zitadel import ZitadelClient, ZitadelError, role_keys
from app.utils import local_path

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/auth", tags=["auth"])

LOGIN_FAILURE = "/login"


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def _start_session(
    db: Session, user, request: Request, response: Response, settings: Settings
) -> None:
    token = sessions.create_session(
        db,
        user,
        settings=settings,
        user_agent=request.headers.get("user-agent"),
        ip=_client_ip(request),
    )
    ttl = sessions.session_ttl(user, settings)
    security.set_cookie(
        response,
        settings.session_cookie_name,
        token,
        settings=settings,
        max_age=int(ttl.total_seconds()),
    )


@router.get("/login")
def login(
    request: Request,
    settings: Settings = Depends(get_settings),
    zitadel: ZitadelClient = Depends(get_zitadel),
) -> RedirectResponse:
    """Starts the OIDC PKCE flow; the browser is sent to Zitadel."""
    verifier, challenge = security.create_pkce_pair()
    state, nonce = security.new_state_nonce()
    payload = {
        "state": state,
        "nonce": nonce,
        "code_verifier": verifier,
        "next": local_path(request.query_params.get("next"), ""),
        "iat": int(time.time()),
    }
    authorize_url = zitadel.authorize_url(
        state=state,
        nonce=nonce,
        code_challenge=challenge,
        redirect_uri=settings.zitadel_redirect_uri,
    )
    response = RedirectResponse(authorize_url, status_code=302)
    security.set_cookie(
        response,
        security.OAUTH_COOKIE,
        security.sign_payload(payload, settings.app_secret),
        settings=settings,
        max_age=security.OAUTH_COOKIE_MAX_AGE,
    )
    # A real Zitadel login must always use the production database.
    security.clear_cookie(response, DEV_COOKIE, settings=settings)
    return response


@router.get("/callback")
def callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    zitadel: ZitadelClient = Depends(get_zitadel),
) -> RedirectResponse:
    """Verifies the IdP response and starts a local server-side session."""
    payload = security.unsign_payload(
        request.cookies.get(security.OAUTH_COOKIE),
        settings.app_secret,
        max_age=security.OAUTH_COOKIE_MAX_AGE,
    )

    if error:
        return RedirectResponse(f"{LOGIN_FAILURE}?error=access_denied", status_code=302)
    if (
        payload is None
        or not code
        or not state
        or not hmac.compare_digest(str(payload.get("state", "")), state)
    ):
        return RedirectResponse(f"{LOGIN_FAILURE}?error=invalid_state", status_code=302)

    try:
        tokens = zitadel.exchange_code(
            code=code,
            code_verifier=payload["code_verifier"],
            redirect_uri=settings.zitadel_redirect_uri,
        )
        id_token = tokens.get("id_token")
        if not id_token:
            raise ZitadelError("token response had no id_token")
        claims = zitadel.verify_id_token(id_token, nonce=payload["nonce"])
    except (ZitadelError, httpx.HTTPError, KeyError) as exc:
        log.warning("zitadel login failed: %s", exc)
        return RedirectResponse(f"{LOGIN_FAILURE}?error=token_exchange_failed", status_code=302)

    roles = role_keys(claims)
    if not roles:
        # Some Zitadel apps only put project roles in the access token. Verify
        # it and use those roles rather than denying a legitimate user.
        access_token = tokens.get("access_token")
        if access_token:
            try:
                roles = role_keys(zitadel.verify_access_token(access_token))
                if roles:
                    log.info("using roles from the access token; ID token had none")
            except ZitadelError as exc:
                log.warning("access token role fallback failed: %s", exc)

    required = set(settings.zitadel_required_role)
    if not required or not (roles & required):
        log.info(
            "login refused: required_roles=%s roles_in_token=%s subject=%s",
            sorted(required),
            sorted(roles),
            claims.get("sub"),
        )
        return RedirectResponse(f"{LOGIN_FAILURE}?error=forbidden", status_code=302)

    user = upsert_user(
        db,
        str(claims["sub"]),
        claims.get("name") or claims.get("preferred_username") or "",
        claims.get("email") or "",
        sorted(roles),
        email_verified=claims.get("email_verified"),
    )
    if not user.is_active:
        return RedirectResponse(f"{LOGIN_FAILURE}?error=inactive", status_code=302)

    target = local_path(payload.get("next"), "")
    if not target:
        target = "/admin" if sessions.is_admin(user, settings) else "/dashboard"

    response = RedirectResponse(target, status_code=302)
    _start_session(db, user, request, response, settings)
    security.clear_cookie(response, security.OAUTH_COOKIE, settings=settings)
    return response


@router.get("/me", response_model=MeOut)
def me(user: Annotated[UserPrincipal, Depends(get_current_user)]):
    return {
        "id": user.user.id,
        "sub": user.sub,
        "name": user.name,
        "email": user.email,
        "roles": user.roles,
        "is_active": user.user.is_active,
    }


def _revoke_and_logout_url(
    request: Request,
    db: Session,
    settings: Settings,
    zitadel: ZitadelClient,
) -> str:
    sessions.revoke_session(db, request.cookies.get(settings.session_cookie_name))
    try:
        return zitadel.end_session_url(post_logout_redirect_uri=settings.zitadel_post_logout_uri)
    except (httpx.HTTPError, KeyError, ValueError):
        # Never trap someone in the app because discovery is down.
        return LOGIN_FAILURE


@router.get("/logout")
def logout(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    zitadel: ZitadelClient = Depends(get_zitadel),
) -> RedirectResponse:
    """Ends the local session and the Zitadel session, then returns to login."""
    target = _revoke_and_logout_url(request, db, settings, zitadel)
    response = RedirectResponse(target, status_code=302)
    security.clear_cookie(response, settings.session_cookie_name, settings=settings)
    security.clear_cookie(response, DEV_COOKIE, settings=settings)
    return response


@router.post("/logout")
def logout_json(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    zitadel: ZitadelClient = Depends(get_zitadel),
) -> Response:
    target = _revoke_and_logout_url(request, db, settings, zitadel)
    response = JSONResponse({"logoutUrl": target})
    security.clear_cookie(response, settings.session_cookie_name, settings=settings)
    security.clear_cookie(response, DEV_COOKIE, settings=settings)
    return response

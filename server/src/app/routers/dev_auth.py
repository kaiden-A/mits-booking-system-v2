from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_dev_db
from app.models.users import User
from app.models.venues import Venue
from app.schemas.dev_auth import (
    DevDatabaseOut,
    DevDeliveryOut,
    DevLoginIn,
    DevLoginOut,
    DevOptionsOut,
    DevRemindersOut,
    DevTestEmailIn,
    DevUserOut,
)
from app.services import notifier, notifications, security, sessions
from app.services.dev_mode import (
    DEV_COOKIE,
    database_target,
    dev_mode_active,
)
from app.services.sessions import user_roles

router = APIRouter(prefix="/api/auth/dev", tags=["dev-auth"])


def require_dev_header(
    x_dev_login: Annotated[str | None, Header()] = None,
) -> None:
    """Simple CSRF guard for dev POSTs; not an authentication secret."""
    if x_dev_login != "1":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Permintaan dev tidak sah.",
        )


def _ensure_enabled(settings: Settings) -> None:
    if not dev_mode_active(settings):
        raise HTTPException(status_code=404, detail="Dev login tidak diaktifkan.")


def _user_out(user: User) -> DevUserOut:
    return DevUserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        roles=user_roles(user),
        is_active=user.is_active,
    )


@router.get("/options", response_model=DevOptionsOut)
def dev_options(
    db: Session = Depends(get_dev_db),
    settings: Settings = Depends(get_settings),
) -> DevOptionsOut:
    _ensure_enabled(settings)
    users = db.scalars(select(User).order_by(User.name)).all()
    return DevOptionsOut(
        enabled=True,
        database=DevDatabaseOut(**database_target(settings.database_url_dev)),
        roles=settings.zitadel_required_role,
        users=[_user_out(user) for user in users],
    )


@router.post("/login", response_model=DevLoginOut)
def dev_login(
    body: DevLoginIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_dev_db),
    settings: Settings = Depends(get_settings),
    _: None = Depends(require_dev_header),
) -> DevLoginOut:
    _ensure_enabled(settings)

    user = db.get(User, body.user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Pengguna dev tidak ditemui.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Akaun ini dinyahaktifkan.")

    allowed = set(settings.zitadel_required_role)
    chosen = [role for role in body.roles if role in allowed]
    if not chosen:
        raise HTTPException(status_code=400, detail="Pilih sekurang-kurangnya satu peranan yang sah.")
    if len(chosen) != len(set(body.roles)):
        raise HTTPException(status_code=400, detail="Terdapat peranan yang tidak sah.")

    # Drop the previous dev session before issuing a new one.
    old_token = request.cookies.get(settings.session_cookie_name)
    if old_token:
        sessions.revoke_session(db, old_token)

    user.roles = ",".join(chosen)
    db.commit()
    db.refresh(user)

    ttl = timedelta(hours=settings.dev_session_ttl_hours)
    token = sessions.create_session(
        db,
        user,
        settings=settings,
        user_agent=request.headers.get("user-agent"),
        ip=request.client.host if request.client else None,
        ttl=ttl,
    )
    max_age = int(ttl.total_seconds())
    security.set_cookie(
        response,
        settings.session_cookie_name,
        token,
        settings=settings,
        max_age=max_age,
    )
    security.set_cookie(
        response,
        DEV_COOKIE,
        "1",
        settings=settings,
        max_age=max_age,
    )
    security.clear_cookie(response, security.OAUTH_COOKIE, settings=settings)

    target = "/admin" if sessions.is_admin(user, settings) else "/dashboard"
    return DevLoginOut(user=_user_out(user), redirect_to=target)


@router.post("/logout")
def dev_logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_dev_db),
    settings: Settings = Depends(get_settings),
    _: None = Depends(require_dev_header),
) -> dict[str, bool]:
    _ensure_enabled(settings)
    sessions.revoke_session(db, request.cookies.get(settings.session_cookie_name))
    security.clear_cookie(response, settings.session_cookie_name, settings=settings)
    security.clear_cookie(response, DEV_COOKIE, settings=settings)
    return {"ok": True}


@router.post("/test-email", response_model=DevDeliveryOut)
def dev_test_email(
    body: DevTestEmailIn,
    db: Session = Depends(get_dev_db),
    settings: Settings = Depends(get_settings),
    _: None = Depends(require_dev_header),
) -> DevDeliveryOut:
    _ensure_enabled(settings)

    user = db.get(User, body.user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Pengguna dev tidak ditemui.")

    venue = db.scalar(select(Venue).where(Venue.active.is_(True)).order_by(Venue.name).limit(1))
    venue_name = venue.name if venue else "Dewan Aljazari"
    venue_location = venue.location if venue else "Blok C · Aras 1"

    html = notifier.render_template(
        "booking_reminder.html.j2",
        user_name=user.name,
        venue_name=venue_name,
        venue_location=venue_location,
        booking_date=date.today().isoformat(),
        start_time="10:00",
        end_time="11:00",
        reason="Ujian sistem e-mel DEV",
    )
    result = notifier.deliver_html(
        user.email,
        f"Ujian e-mel dev: {venue_name}",
        html,
        to_name=user.name,
        tags=["dev_email_test"],
    )
    return DevDeliveryOut(
        ok=result.ok,
        to=result.to,
        original_to=result.original_to,
        redirected=result.redirected,
        mocked=result.mocked,
        message_id=result.message_id,
    )


@router.post("/run-reminders", response_model=DevRemindersOut)
def dev_run_reminders(
    db: Session = Depends(get_dev_db),
    settings: Settings = Depends(get_settings),
    _: None = Depends(require_dev_header),
) -> DevRemindersOut:
    _ensure_enabled(settings)
    return DevRemindersOut(**notifications.compute_due(db))

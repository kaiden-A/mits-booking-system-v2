from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session as DbSession

from app.config import Settings
from app.models.sessions import Session
from app.models.users import User
from app.services import security


def user_roles(user: User) -> list[str]:
    return [role for role in user.roles.split(",") if role]


def is_admin(user: User, settings: Settings) -> bool:
    return bool(set(user_roles(user)) & set(settings.admin_roles))


def session_ttl(user: User, settings: Settings) -> timedelta:
    days = settings.admin_session_ttl_days if is_admin(user, settings) else settings.session_ttl_days
    return timedelta(days=days)


def create_session(
    db: DbSession,
    user: User,
    *,
    settings: Settings,
    user_agent: str | None = None,
    ip: str | None = None,
    ttl: timedelta | None = None,
) -> str:
    """Creates a server-side session and returns the raw cookie token."""
    token = security.new_session_token()
    lifetime = ttl or session_ttl(user, settings)
    db.add(
        Session(
            token_hash=security.hash_token(token),
            user_id=user.id,
            expires_at=datetime.now(timezone.utc) + lifetime,
            user_agent=(user_agent or "")[:400] or None,
            ip=(ip or "")[:64] or None,
        )
    )
    db.commit()
    return token


def session_user(
    db: DbSession, token: str | None, *, settings: Settings, rolling: bool = True
) -> User | None:
    if not token:
        return None
    now = datetime.now(timezone.utc)
    row = db.get(Session, security.hash_token(token))
    if row is None or row.revoked_at is not None or row.expires_at <= now:
        return None

    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        return None

    # Rolling refresh: sessions stay alive while they are being used. Dev
    # sessions keep their short fixed TTL instead.
    if rolling:
        ttl = session_ttl(user, settings)
        if row.expires_at - now < ttl / 2:
            row.expires_at = now + ttl
            db.commit()

    return user


def revoke_session(db: DbSession, token: str | None) -> None:
    if not token:
        return
    row = db.get(Session, security.hash_token(token))
    if row is not None and row.revoked_at is None:
        row.revoked_at = datetime.now(timezone.utc)
        db.commit()

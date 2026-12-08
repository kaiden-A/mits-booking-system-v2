import uuid

from app.schemas.common import CamelModel


class DevDatabaseOut(CamelModel):
    host: str
    name: str


class DevUserOut(CamelModel):
    id: uuid.UUID
    name: str
    email: str
    roles: list[str]
    is_active: bool


class DevOptionsOut(CamelModel):
    enabled: bool
    database: DevDatabaseOut
    roles: list[str]
    users: list[DevUserOut]


class DevLoginIn(CamelModel):
    user_id: uuid.UUID
    roles: list[str]


class DevLoginOut(CamelModel):
    user: DevUserOut
    redirect_to: str


class DevTestEmailIn(CamelModel):
    user_id: uuid.UUID


class DevDeliveryOut(CamelModel):
    ok: bool
    to: str
    original_to: str
    redirected: bool
    mocked: bool
    message_id: str | None = None


class DevRemindersOut(CamelModel):
    created: int
    sent: int
    skipped: int

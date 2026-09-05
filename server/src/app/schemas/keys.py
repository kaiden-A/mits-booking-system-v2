import uuid
from datetime import datetime

from app.schemas.common import CamelModel


class UserKeyOut(CamelModel):
    id: uuid.UUID
    venue_id: uuid.UUID
    venue_name: str
    status: str
    holder: str | None = None
    taken_at: datetime | None = None


class AdminKeyOut(UserKeyOut):
    pass


class KeyHistoryOut(CamelModel):
    id: uuid.UUID
    venue: str
    holder: str
    taken_at: datetime
    returned_at: datetime


class KeyStatsOut(CamelModel):
    total: int
    available: int
    checked_out: int


class AdminKeysOut(CamelModel):
    stats: KeyStatsOut
    keys: list[AdminKeyOut]
    history: list[KeyHistoryOut]
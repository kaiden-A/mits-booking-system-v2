import uuid
from datetime import datetime

from pydantic import BaseModel

from app.schemas.common import CamelModel


class NotificationOut(CamelModel):
    id: uuid.UUID
    booking_id: uuid.UUID
    type: str
    title: str
    message: str
    scheduled_for: datetime
    sent_at: datetime | None = None
    read_at: datetime | None = None
    created_at: datetime


class NotificationsOut(CamelModel):
    items: list[NotificationOut]
    unread: int
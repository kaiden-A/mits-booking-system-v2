import uuid
from datetime import datetime

from app.schemas.common import CamelModel


class NewsOut(CamelModel):
    id: uuid.UUID
    title: str
    description: str
    category: str
    created_at: datetime


class NewsIn(CamelModel):
    title: str
    description: str
    category: str


class NewsCreatedOut(NewsOut):
    emailed_count: int
import uuid
from datetime import datetime

from pydantic import BaseModel

from app.schemas.common import CamelModel


class NewsOut(CamelModel):
    id: uuid.UUID
    title: str
    description: str
    category: str
    created_at: datetime


class NewsIn(BaseModel):
    title: str
    description: str
    category: str
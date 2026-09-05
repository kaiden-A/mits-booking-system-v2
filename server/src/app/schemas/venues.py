import uuid

from pydantic import BaseModel

from app.schemas.common import CamelModel


class VenueOut(CamelModel):
    id: uuid.UUID
    name: str
    location: str
    capacity: int
    active: bool
    key_status: str | None = None
    key_holder: str | None = None


class VenueCreateIn(BaseModel):
    name: str
    location: str
    capacity: int


class VenueStatusIn(BaseModel):
    active: bool
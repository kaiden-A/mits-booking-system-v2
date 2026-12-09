import uuid

from app.schemas.common import CamelModel


class VenueOut(CamelModel):
    id: uuid.UUID
    name: str
    location: str
    capacity: int
    active: bool


class VenueCreateIn(CamelModel):
    name: str
    location: str
    capacity: int


class VenueStatusIn(CamelModel):
    active: bool
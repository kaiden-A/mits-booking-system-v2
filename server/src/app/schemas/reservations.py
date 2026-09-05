import uuid
from datetime import date, time

from pydantic import BaseModel, Field

from app.schemas.common import CamelModel


class AvailabilitySlotOut(CamelModel):
    start: str
    end: str
    status: str
    owner: str = ""


class DaySegmentOut(CamelModel):
    type: str
    start: str
    end: str
    user_name: str = ""
    reason: str = ""
    duration_min: int = 0
    is_mine: bool = False


class ReservationOut(CamelModel):
    id: uuid.UUID
    venue_id: uuid.UUID
    venue_name: str
    venue_location: str
    booking_date: date
    start_time: str
    end_time: str
    duration_min: int
    reason: str
    status: str


class AdminReservationOut(ReservationOut):
    user_id: uuid.UUID
    user_name: str
    user_email: str


class CreateReservationIn(BaseModel):
    venue_id: uuid.UUID
    date: date
    start_times: list[str] = Field(min_length=1)
    duration_min: int = Field(gt=0, le=600)
    reason: str = Field(min_length=1)


class ConflictOut(CamelModel):
    start: str
    end: str
    owner: str = ""


class CreateReservationResult(CamelModel):
    created: list[str]
    conflicts: list[ConflictOut] = []


class MassBookingIn(BaseModel):
    user_id: uuid.UUID
    venue_id: uuid.UUID
    date_begin: date
    date_end: date
    duration_min: int = Field(gt=0, le=600)
    reason: str = Field(min_length=1)


class MassBookingResult(CamelModel):
    created_count: int
    conflict_count: int
    dates_count: int
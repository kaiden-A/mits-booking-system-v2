from app.schemas.common import CamelModel
from app.schemas.reservations import AdminReservationOut
from app.schemas.venues import VenueOut


class AdminOverviewOut(CamelModel):
    total_bookings: int
    active_venues: int
    today_count: int
    today_bookings: list[AdminReservationOut]
    venues: list[VenueOut]
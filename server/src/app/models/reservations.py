import uuid
from datetime import date, datetime, time

from sqlalchemy import CheckConstraint, Computed, Date, DateTime, ForeignKey, Text, Time, Uuid, func, text
from sqlalchemy.dialects.postgresql import ExcludeConstraint, TSTZRANGE
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Reservation(Base):
    __tablename__ = "reservations"
    __table_args__ = (
        CheckConstraint("end_time > start_time", name="ck_reservations_end_after_start"),
        ExcludeConstraint(
            ("venue_id", "="),
            ("during", "&&"),
            using="gist",
            name="no_overlap",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4, server_default=text("gen_random_uuid()")
    )
    legacy_v1_id: Mapped[str | None] = mapped_column(Text, nullable=True, unique=True, index=True)
    venue_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("venues.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    booking_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    during = mapped_column(
        TSTZRANGE,
        Computed(
            "tstzrange((booking_date + start_time) AT TIME ZONE 'Asia/Kuala_Lumpur',"
            " (booking_date + end_time) AT TIME ZONE 'Asia/Kuala_Lumpur')",
            persisted=True,
        ),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=func.now(), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=func.now(), server_default=func.now(), onupdate=func.now()
    )
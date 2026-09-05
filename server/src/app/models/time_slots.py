from datetime import time

from sqlalchemy import Time
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class TimeSlot(Base):
    __tablename__ = "time_slots"

    start_time: Mapped[time] = mapped_column(Time, primary_key=True)
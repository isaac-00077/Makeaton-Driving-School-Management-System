"""Database model for driving instructors."""
from datetime import time
from decimal import Decimal
from enum import StrEnum
import uuid

from sqlalchemy import CheckConstraint, Index, Numeric, String, Time, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.database import Base, TimestampMixin


class Gender(StrEnum):
    FEMALE = "FEMALE"
    MALE = "MALE"
    OTHER = "OTHER"


class VehicleQualification(StrEnum):
    CAR = "CAR"
    SCOOTER = "SCOOTER"
    BOTH = "BOTH"


class InstructorStatus(StrEnum):
    AVAILABLE = "AVAILABLE"
    ON_LEAVE = "ON_LEAVE"
    INACTIVE = "INACTIVE"


class Instructor(Base, TimestampMixin):
    """Driving instructor employed by FirstGear."""

    __tablename__ = "instructors"
    __table_args__ = (
        CheckConstraint("gender IN ('FEMALE', 'MALE', 'OTHER')", name="gender_valid"),
        CheckConstraint(
            "vehicle_qualification IN ('CAR', 'SCOOTER', 'BOTH')",
            name="vehicle_qualification_valid",
        ),
        CheckConstraint(
            "status IN ('AVAILABLE', 'ON_LEAVE', 'INACTIVE')",
            name="status_valid",
        ),
        CheckConstraint("shift_start < shift_end", name="valid_shift"),
        CheckConstraint("hourly_rate >= 0", name="valid_rate"),
        Index("ix_instructors_created_at", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    full_name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    phone: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    gender: Mapped[str] = mapped_column(String(20), nullable=False)
    vehicle_qualification: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    shift_start: Mapped[time] = mapped_column(Time(), nullable=False)
    shift_end: Mapped[time] = mapped_column(Time(), nullable=False)
    hourly_rate: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=InstructorStatus.AVAILABLE.value,
        server_default=text("'AVAILABLE'"),
        index=True,
    )

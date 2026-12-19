"""Database model for driving instructors."""
import enum
from datetime import time
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, Enum, Numeric, String, Time
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Gender(str, enum.Enum):
    FEMALE = "FEMALE"
    MALE = "MALE"
    OTHER = "OTHER"


class VehicleQualification(str, enum.Enum):
    CAR = "CAR"
    SCOOTER = "SCOOTER"
    BOTH = "BOTH"


class InstructorStatus(str, enum.Enum):
    AVAILABLE = "AVAILABLE"
    ON_LEAVE = "ON_LEAVE"
    INACTIVE = "INACTIVE"


class Instructor(Base):
    __tablename__ = "instructors"
    __table_args__ = (
        CheckConstraint("shift_start < shift_end", name="ck_instructors_valid_shift"),
        CheckConstraint("hourly_rate >= 0", name="ck_instructors_valid_rate"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    full_name: Mapped[str] = mapped_column(String(100), nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    gender: Mapped[Gender] = mapped_column(
        Enum(Gender, name="gender"),
        nullable=False,
    )
    vehicle_qualification: Mapped[VehicleQualification] = mapped_column(
        Enum(VehicleQualification, name="vehicle_qualification"),
        nullable=False,
    )
    shift_start: Mapped[time] = mapped_column(Time(), nullable=False)
    shift_end: Mapped[time] = mapped_column(Time(), nullable=False)
    hourly_rate: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    status: Mapped[InstructorStatus] = mapped_column(
        Enum(InstructorStatus, name="instructor_status"),
        nullable=False,
        default=InstructorStatus.AVAILABLE,
    )

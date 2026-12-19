"""Database model for training vehicles."""
import enum
from uuid import UUID, uuid4

from sqlalchemy import Boolean, CheckConstraint, Enum, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class VehicleType(str, enum.Enum):
    CAR = "CAR"
    SCOOTER = "SCOOTER"


class VehicleStatus(str, enum.Enum):
    AVAILABLE = "AVAILABLE"
    MAINTENANCE = "MAINTENANCE"
    BREAKDOWN = "BREAKDOWN"
    INACTIVE = "INACTIVE"


class Vehicle(Base):
    __tablename__ = "vehicles"
    __table_args__ = (
        CheckConstraint("odometer >= 0", name="ck_vehicles_valid_odometer"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    registration_number: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    vehicle_type: Mapped[VehicleType] = mapped_column(
        Enum(VehicleType, name="vehicle_type"),
        nullable=False,
    )
    model: Mapped[str] = mapped_column(String(100), nullable=False)
    is_dual_control: Mapped[bool] = mapped_column(Boolean(), nullable=False, default=False)
    status: Mapped[VehicleStatus] = mapped_column(
        Enum(VehicleStatus, name="vehicle_status"),
        nullable=False,
        default=VehicleStatus.AVAILABLE,
    )
    odometer: Mapped[int] = mapped_column(Integer(), nullable=False, default=0)

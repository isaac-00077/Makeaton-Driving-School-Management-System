"""Database model for training vehicles."""
from enum import StrEnum
import uuid

from sqlalchemy import Boolean, CheckConstraint, Index, Integer, String, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.core.constants import VehicleType
from backend.app.database import Base, TimestampMixin

# Re-export VehicleType so existing imports from this module continue working
__all__ = ["Vehicle", "VehicleStatus", "VehicleType"]


class VehicleStatus(StrEnum):
    AVAILABLE = "AVAILABLE"
    MAINTENANCE = "MAINTENANCE"
    BREAKDOWN = "BREAKDOWN"
    INACTIVE = "INACTIVE"


class Vehicle(Base, TimestampMixin):
    """Training vehicle (dual-control car or scooter) operated by FirstGear."""

    __tablename__ = "vehicles"
    __table_args__ = (
        CheckConstraint("vehicle_type IN ('CAR', 'SCOOTER')", name="vehicle_type_valid"),
        CheckConstraint(
            "status IN ('AVAILABLE', 'MAINTENANCE', 'BREAKDOWN', 'INACTIVE')",
            name="status_valid",
        ),
        CheckConstraint("odometer >= 0", name="valid_odometer"),
        Index("ix_vehicles_created_at", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    registration_number: Mapped[str] = mapped_column(
        String(20), unique=True, nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    vehicle_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    model: Mapped[str] = mapped_column(String(100), nullable=False)
    is_dual_control: Mapped[bool] = mapped_column(
        Boolean(),
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=VehicleStatus.AVAILABLE.value,
        server_default=text("'AVAILABLE'"),
        index=True,
    )
    odometer: Mapped[int] = mapped_column(
        Integer(),
        nullable=False,
        default=0,
        server_default=text("0"),
    )

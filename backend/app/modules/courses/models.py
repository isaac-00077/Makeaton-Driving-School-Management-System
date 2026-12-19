from decimal import Decimal
from enum import StrEnum
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.database import Base, TimestampMixin


class PricingType(StrEnum):
    """Supported course pricing models."""

    PACKAGE = "PACKAGE"
    PER_LESSON = "PER_LESSON"


class Course(Base, TimestampMixin):
    """Driving school course catalogue item."""

    __tablename__ = "courses"
    __table_args__ = (
        CheckConstraint("vehicle_type IN ('CAR', 'SCOOTER')", name="vehicle_type_valid"),
        CheckConstraint("pricing_type IN ('PACKAGE', 'PER_LESSON')", name="pricing_type_valid"),
        CheckConstraint("price >= 0", name="price_nonnegative"),
        CheckConstraint("duration_minutes > 0", name="duration_positive"),
        CheckConstraint("simulator_sessions >= 0", name="simulator_sessions_nonnegative"),
        CheckConstraint(
            "extra_lesson_price IS NULL OR extra_lesson_price >= 0",
            name="extra_lesson_price_nonnegative",
        ),
        CheckConstraint(
            "(pricing_type = 'PACKAGE' AND total_lessons IS NOT NULL AND total_lessons > 0) "
            "OR (pricing_type = 'PER_LESSON' AND (total_lessons IS NULL OR total_lessons > 0))",
            name="total_lessons_matches_pricing",
        ),
        Index("ix_courses_created_at", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    vehicle_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    pricing_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total_lessons: Mapped[int | None] = mapped_column(Integer, nullable=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    includes_pickup: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    includes_theory: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    simulator_sessions: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    includes_licence_service: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    includes_rto_booking: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    includes_test_vehicle: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    requires_driving_licence: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    extra_lesson_price: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true"), index=True
    )

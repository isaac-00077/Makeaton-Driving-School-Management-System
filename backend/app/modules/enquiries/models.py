import uuid
from datetime import time
from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, CheckConstraint, Index, String, Text, Time, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.database import Base, TimestampMixin

if TYPE_CHECKING:
    from backend.app.modules.learners.models import Learner


class EnquirySource(StrEnum):
    PHONE = "PHONE"
    WHATSAPP = "WHATSAPP"
    WALK_IN = "WALK_IN"


class EnquiryStatus(StrEnum):
    NEW = "NEW"
    CONTACTED = "CONTACTED"
    TRIAL_BOOKED = "TRIAL_BOOKED"
    CONVERTED = "CONVERTED"
    LOST = "LOST"


class Enquiry(Base, TimestampMixin):
    """Potential customer enquiry prior to learner registration."""

    __tablename__ = "enquiries"
    __table_args__ = (
        CheckConstraint(
            "source IN ('PHONE', 'WHATSAPP', 'WALK_IN')",
            name="source_valid",
        ),
        CheckConstraint(
            "interested_vehicle IN ('CAR', 'SCOOTER')",
            name="interested_vehicle_valid",
        ),
        CheckConstraint(
            "status IN ('NEW', 'CONTACTED', 'TRIAL_BOOKED', 'CONVERTED', 'LOST')",
            name="status_valid",
        ),
        CheckConstraint(
            "preferred_instructor_gender IS NULL OR preferred_instructor_gender IN ('MALE', 'FEMALE', 'ANY')",
            name="preferred_instructor_gender_valid",
        ),
        Index("ix_enquiries_created_at", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    full_name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    phone: Mapped[str] = mapped_column(String(15), nullable=False, index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    source: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    interested_vehicle: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    has_learner_licence: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    preferred_time: Mapped[time | None] = mapped_column(Time, nullable=True)
    pickup_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    trial_required: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    preferred_instructor_gender: Mapped[str | None] = mapped_column(String(20), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=EnquiryStatus.NEW.value,
        server_default=text("'NEW'"),
        index=True,
    )

    learner: Mapped["Learner | None"] = relationship(
        "Learner",
        back_populates="enquiry",
        uselist=False,
    )

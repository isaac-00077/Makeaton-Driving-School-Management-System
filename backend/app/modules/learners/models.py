import uuid
from datetime import date, time
from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    String,
    Text,
    Time,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.database import Base, TimestampMixin

if TYPE_CHECKING:
    from backend.app.modules.enquiries.models import Enquiry


class LearnerStatus(StrEnum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"


class Learner(Base, TimestampMixin):
    """Registered driving school learner."""

    __tablename__ = "learners"
    __table_args__ = (
        CheckConstraint(
            "preferred_vehicle IN ('CAR', 'SCOOTER')",
            name="preferred_vehicle_valid",
        ),
        CheckConstraint(
            "status IN ('ACTIVE', 'INACTIVE')",
            name="status_valid",
        ),
        CheckConstraint(
            "preferred_instructor_gender IS NULL OR preferred_instructor_gender IN ('MALE', 'FEMALE', 'ANY')",
            name="preferred_instructor_gender_valid",
        ),
        Index("ix_learners_created_at", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    enquiry_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("enquiries.id", ondelete="RESTRICT"),
        nullable=True,
        unique=True,
        index=True,
    )
    full_name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    phone: Mapped[str] = mapped_column(String(15), nullable=False, index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    preferred_vehicle: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    preferred_time: Mapped[time | None] = mapped_column(Time, nullable=True)
    pickup_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    has_learner_licence: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    preferred_instructor_gender: Mapped[str | None] = mapped_column(String(20), nullable=True)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=LearnerStatus.ACTIVE.value,
        server_default=text("'ACTIVE'"),
        index=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    enquiry: Mapped["Enquiry | None"] = relationship(
        "Enquiry",
        back_populates="learner",
    )

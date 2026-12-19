from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum
from typing import TYPE_CHECKING
import uuid

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.database import Base, TimestampMixin, utc_now

if TYPE_CHECKING:
    from backend.app.modules.courses.models import Course
    from backend.app.modules.learners.models import Learner


class EnrollmentStatus(StrEnum):
    """Lifecycle status for a learner course enrollment."""

    ACTIVE = "ACTIVE"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class CreditTransactionType(StrEnum):
    """Append-only lesson credit ledger event types."""

    INITIAL_ALLOCATION = "INITIAL_ALLOCATION"
    EXTRA_ALLOCATION = "EXTRA_ALLOCATION"
    RESERVE = "RESERVE"
    RELEASE = "RELEASE"
    CONSUME_RESERVED = "CONSUME_RESERVED"
    CONSUME_UNRESERVED = "CONSUME_UNRESERVED"
    ADJUSTMENT_ADD = "ADJUSTMENT_ADD"
    ADJUSTMENT_REMOVE = "ADJUSTMENT_REMOVE"


class Enrollment(Base, TimestampMixin):
    """A learner's enrollment in a course with snapshotted terms and lesson credit balances."""

    __tablename__ = "enrollments"
    __table_args__ = (
        CheckConstraint("vehicle_type IN ('CAR', 'SCOOTER')", name="vehicle_type_valid"),
        CheckConstraint(
            "status IN ('ACTIVE', 'COMPLETED', 'CANCELLED')",
            name="status_valid",
        ),
        CheckConstraint("agreed_price >= 0", name="agreed_price_nonnegative"),
        CheckConstraint("duration_minutes > 0", name="duration_positive"),
        CheckConstraint("reserved_lessons >= 0", name="reserved_nonnegative"),
        CheckConstraint(
            "remaining_lessons >= reserved_lessons",
            name="remaining_gte_reserved",
        ),
        CheckConstraint(
            "total_lessons >= remaining_lessons",
            name="total_gte_remaining",
        ),
        Index(
            "uq_enrollments_active_learner_course",
            "learner_id",
            "course_id",
            unique=True,
            postgresql_where=text("status = 'ACTIVE'"),
        ),
        Index("ix_enrollments_created_at", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("learners.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    course_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("courses.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    agreed_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    vehicle_type: Mapped[str] = mapped_column(String(20), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    total_lessons: Mapped[int] = mapped_column(Integer, nullable=False)
    remaining_lessons: Mapped[int] = mapped_column(Integer, nullable=False)
    reserved_lessons: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    enrollment_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=EnrollmentStatus.ACTIVE.value,
        server_default=text("'ACTIVE'"),
        index=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    learner: Mapped["Learner"] = relationship("Learner", foreign_keys=[learner_id])
    course: Mapped["Course"] = relationship("Course", foreign_keys=[course_id])
    credit_transactions: Mapped[list["LessonCreditTransaction"]] = relationship(
        "LessonCreditTransaction",
        back_populates="enrollment",
        order_by="LessonCreditTransaction.created_at.desc()",
    )

    @property
    def available_lessons(self) -> int:
        """Computed unreserved credits available for booking."""
        return self.remaining_lessons - self.reserved_lessons

    @property
    def consumed_lessons(self) -> int:
        """Computed credits already consumed."""
        return self.total_lessons - self.remaining_lessons


class LessonCreditTransaction(Base):
    """Append-only ledger recording every lesson credit change for an enrollment."""

    __tablename__ = "lesson_credit_transactions"
    __table_args__ = (
        CheckConstraint(
            "transaction_type IN ("
            "'INITIAL_ALLOCATION', 'EXTRA_ALLOCATION', 'RESERVE', 'RELEASE', "
            "'CONSUME_RESERVED', 'CONSUME_UNRESERVED', 'ADJUSTMENT_ADD', 'ADJUSTMENT_REMOVE'"
            ")",
            name="transaction_type_valid",
        ),
        CheckConstraint("quantity > 0", name="quantity_positive"),
        CheckConstraint("amount IS NULL OR amount >= 0", name="amount_nonnegative"),
        Index("ix_lesson_credit_transactions_created_at", "created_at"),
        Index("ix_lesson_credit_transactions_enrollment_lesson", "enrollment_id", "lesson_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("enrollments.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    # Intentionally nullable UUID without FK during Round 2A; FK to lessons.id added in Round 2 integration
    lesson_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        nullable=True,
        index=True,
    )
    transaction_type: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(
        String(150), unique=True, nullable=False, index=True
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=text("TIMEZONE('utc', CURRENT_TIMESTAMP)"),
        nullable=False,
    )

    enrollment: Mapped["Enrollment"] = relationship(
        "Enrollment",
        back_populates="credit_transactions",
    )

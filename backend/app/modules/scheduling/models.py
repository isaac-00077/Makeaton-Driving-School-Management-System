from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.database import Base, TimestampMixin

BLOCKING = ("SCHEDULED", "IN_PROGRESS", "COMPLETED")


class Lesson(Base, TimestampMixin):
    __tablename__ = "lessons"
    __table_args__ = (
        CheckConstraint("end_time > start_time", name="positive_interval"),
        CheckConstraint("status IN ('SCHEDULED','IN_PROGRESS','COMPLETED','CANCELLED','CANCELLED_LATE','NO_SHOW')", name="valid_status"),
        CheckConstraint("attendance_status IN ('PENDING','PRESENT','ABSENT')", name="valid_attendance"),
        CheckConstraint("cancelled_by IN ('LEARNER','SCHOOL')", name="valid_origin"),
        CheckConstraint("actual_duration_minutes > 0", name="positive_duration"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    enrollment_id: Mapped[UUID] = mapped_column(ForeignKey("enrollments.id"), index=True)
    learner_id: Mapped[UUID] = mapped_column(ForeignKey("learners.id"), index=True)
    instructor_id: Mapped[UUID] = mapped_column(ForeignKey("instructors.id"), index=True)
    vehicle_id: Mapped[UUID] = mapped_column(ForeignKey("vehicles.id"), index=True)
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(30), index=True, default="SCHEDULED")
    attendance_status: Mapped[str] = mapped_column(String(20), default="PENDING")
    pickup_address: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    cancellation_reason: Mapped[str | None] = mapped_column(Text)
    cancelled_by: Mapped[str | None] = mapped_column(String(20))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    actual_duration_minutes: Mapped[int | None]

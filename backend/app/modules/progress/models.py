from datetime import date, datetime
from enum import StrEnum
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.database import Base, TimestampMixin, utc_now


class ReadinessStatus(StrEnum):
    NOT_ASSESSED = "NOT_ASSESSED"
    NEEDS_PRACTICE = "NEEDS_PRACTICE"
    ALMOST_READY = "ALMOST_READY"
    READY = "READY"


class TrainingSessionType(StrEnum):
    THEORY = "THEORY"
    SIMULATOR = "SIMULATOR"


class TrainingAttendanceStatus(StrEnum):
    PENDING = "PENDING"
    PRESENT = "PRESENT"
    ABSENT = "ABSENT"


class TrainingCompletionStatus(StrEnum):
    SCHEDULED = "SCHEDULED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class Skill(Base, TimestampMixin):
    """Configurable catalogue of practical driving skills per vehicle type."""

    __tablename__ = "skills"
    __table_args__ = (
        CheckConstraint("vehicle_type IN ('CAR', 'SCOOTER')", name="vehicle_type_valid"),
        UniqueConstraint("code", name="uq_skills_code"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    vehicle_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))


class LessonAssessment(Base, TimestampMixin):
    """Instructor feedback recorded for a completed practical lesson (never deducts credits)."""

    __tablename__ = "lesson_assessments"
    __table_args__ = (
        CheckConstraint("overall_rating BETWEEN 1 AND 5", name="overall_rating_valid"),
        UniqueConstraint("lesson_id", name="uq_lesson_assessments_lesson_id"),
        Index("ix_lesson_assessments_enrollment_date", "enrollment_id", "assessment_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    lesson_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("lessons.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("enrollments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    instructor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("instructors.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    assessment_date: Mapped[date] = mapped_column(Date, nullable=False)
    overall_rating: Mapped[int] = mapped_column(Integer, nullable=False)
    observations: Mapped[str | None] = mapped_column(Text, nullable=True)
    mistakes_and_improvements: Mapped[str | None] = mapped_column(Text, nullable=True)
    next_lesson_recommendations: Mapped[str | None] = mapped_column(Text, nullable=True)
    safety_concerns: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )

    skill_ratings: Mapped[list["LessonSkillRating"]] = relationship(
        "LessonSkillRating",
        back_populates="assessment",
        cascade="all, delete-orphan",
    )


class LessonSkillRating(Base):
    """Per-skill rating (1-5) captured within a lesson assessment."""

    __tablename__ = "lesson_skill_ratings"
    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name="rating_valid"),
        UniqueConstraint("assessment_id", "skill_id", name="uq_assessment_skill"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("lesson_assessments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    skill_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("skills.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=text("TIMEZONE('utc', CURRENT_TIMESTAMP)"), nullable=False
    )

    assessment: Mapped["LessonAssessment"] = relationship("LessonAssessment", back_populates="skill_ratings")
    skill: Mapped["Skill"] = relationship("Skill")


class LearnerReadiness(Base):
    """Append-only history of explicit instructor-assessed driving test readiness."""

    __tablename__ = "learner_readiness"
    __table_args__ = (
        CheckConstraint(
            "readiness_status IN ('NOT_ASSESSED', 'NEEDS_PRACTICE', 'ALMOST_READY', 'READY')",
            name="status_valid",
        ),
        CheckConstraint("recommended_additional_lessons >= 0", name="extra_lessons_nonnegative"),
        Index("ix_learner_readiness_enrollment_date", "enrollment_id", "assessed_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("enrollments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    assessed_by_instructor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("instructors.id", ondelete="RESTRICT"), nullable=False
    )
    assessment_date: Mapped[date] = mapped_column(Date, nullable=False)
    readiness_status: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    recommended_additional_lessons: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_by_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    assessed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=text("TIMEZONE('utc', CURRENT_TIMESTAMP)"), nullable=False
    )


class TrainingSession(Base, TimestampMixin):
    """Lightweight theory & simulator session tracker (never deducts practical credits)."""

    __tablename__ = "training_sessions"
    __table_args__ = (
        CheckConstraint("session_type IN ('THEORY', 'SIMULATOR')", name="session_type_valid"),
        CheckConstraint("duration_minutes > 0", name="duration_positive"),
        CheckConstraint("attendance_status IN ('PENDING', 'PRESENT', 'ABSENT')", name="attendance_valid"),
        CheckConstraint("completion_status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED')", name="completion_valid"),
        Index("ix_training_sessions_enrollment_type", "enrollment_id", "session_type"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("enrollments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    session_type: Mapped[str] = mapped_column(String(20), nullable=False)
    session_date: Mapped[date] = mapped_column(Date, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    instructor_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("instructors.id", ondelete="SET NULL"), nullable=True
    )
    attendance_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=TrainingAttendanceStatus.PENDING.value, server_default=text("'PENDING'")
    )
    completion_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=TrainingCompletionStatus.SCHEDULED.value, server_default=text("'SCHEDULED'")
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_by_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )

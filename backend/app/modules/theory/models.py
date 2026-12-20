from datetime import datetime
from decimal import Decimal
from enum import StrEnum
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.database import Base, TimestampMixin, utc_now


class TheoryCategory(StrEnum):
    ROAD_SIGNS = "ROAD_SIGNS"
    TRAFFIC_SIGNALS = "TRAFFIC_SIGNALS"
    TRAFFIC_RULES = "TRAFFIC_RULES"
    ROAD_MARKINGS = "ROAD_MARKINGS"
    SAFE_DRIVING = "SAFE_DRIVING"
    PARKING_RULES = "PARKING_RULES"
    EMERGENCY_SITUATIONS = "EMERGENCY_SITUATIONS"
    TWO_WHEELER_SAFETY = "TWO_WHEELER_SAFETY"
    CAR_DRIVING_SAFETY = "CAR_DRIVING_SAFETY"


class QuestionDifficulty(StrEnum):
    EASY = "EASY"
    MEDIUM = "MEDIUM"
    HARD = "HARD"


class TheoryVehicleApplicability(StrEnum):
    CAR = "CAR"
    SCOOTER = "SCOOTER"
    BOTH = "BOTH"


class AttemptStatus(StrEnum):
    IN_PROGRESS = "IN_PROGRESS"
    SUBMITTED = "SUBMITTED"
    EXPIRED = "EXPIRED"


class TheoryQuestion(Base, TimestampMixin):
    """Practice theory MCQ question (not an official government RTO database)."""

    __tablename__ = "theory_questions"
    __table_args__ = (
        CheckConstraint(
            "category IN ('ROAD_SIGNS', 'TRAFFIC_SIGNALS', 'TRAFFIC_RULES', 'ROAD_MARKINGS', "
            "'SAFE_DRIVING', 'PARKING_RULES', 'EMERGENCY_SITUATIONS', 'TWO_WHEELER_SAFETY', 'CAR_DRIVING_SAFETY')",
            name="category_valid",
        ),
        CheckConstraint("vehicle_applicability IN ('CAR', 'SCOOTER', 'BOTH')", name="vehicle_valid"),
        CheckConstraint("difficulty IN ('EASY', 'MEDIUM', 'HARD')", name="difficulty_valid"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question_code: Mapped[str | None] = mapped_column(String(50), unique=True, nullable=True, index=True)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    vehicle_applicability: Mapped[str] = mapped_column(
        String(20), nullable=False, default="BOTH", server_default=text("'BOTH'"), index=True
    )
    difficulty: Mapped[str] = mapped_column(
        String(20), nullable=False, default="EASY", server_default=text("'EASY'")
    )
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    sign_svg_key: Mapped[str | None] = mapped_column(String(60), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"), index=True)

    options: Mapped[list["TheoryQuestionOption"]] = relationship(
        "TheoryQuestionOption",
        back_populates="question",
        cascade="all, delete-orphan",
        order_by="TheoryQuestionOption.sort_order.asc()",
    )


class TheoryQuestionOption(Base):
    __tablename__ = "theory_question_options"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("theory_questions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    option_text: Mapped[str] = mapped_column(String(300), nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    question: Mapped["TheoryQuestion"] = relationship("TheoryQuestion", back_populates="options")


class MockTest(Base, TimestampMixin):
    """Configurable internal practice mock test template."""

    __tablename__ = "mock_tests"
    __table_args__ = (
        CheckConstraint("question_count > 0", name="question_count_positive"),
        CheckConstraint("duration_minutes > 0", name="duration_positive"),
        CheckConstraint("pass_percentage > 0 AND pass_percentage <= 100", name="pass_pct_valid"),
        CheckConstraint("vehicle_applicability IN ('CAR', 'SCOOTER', 'BOTH')", name="vehicle_valid"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    vehicle_applicability: Mapped[str] = mapped_column(
        String(20), nullable=False, default="BOTH", server_default=text("'BOTH'")
    )
    question_count: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    pass_percentage: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("60.00"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))


class MockTestAttempt(Base):
    """A learner's practice mock test attempt with server-enforced timing and immutable scoring."""

    __tablename__ = "mock_test_attempts"
    __table_args__ = (
        CheckConstraint("status IN ('IN_PROGRESS', 'SUBMITTED', 'EXPIRED')", name="status_valid"),
        CheckConstraint("total_questions > 0", name="total_questions_positive"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    mock_test_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("mock_tests.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    learner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("enrollments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="IN_PROGRESS", index=True)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    pass_percentage: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    correct_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    incorrect_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    unanswered_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    score_percentage: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    passed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    started_by_user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )

    attempt_questions: Mapped[list["MockTestAttemptQuestion"]] = relationship(
        "MockTestAttemptQuestion",
        back_populates="attempt",
        cascade="all, delete-orphan",
        order_by="MockTestAttemptQuestion.question_order.asc()",
    )
    answers: Mapped[list["MockTestAnswer"]] = relationship(
        "MockTestAnswer",
        back_populates="attempt",
        cascade="all, delete-orphan",
    )


class MockTestAttemptQuestion(Base):
    """Immutable snapshot of question text, options, and correct answer for a historical attempt."""

    __tablename__ = "mock_test_attempt_questions"
    __table_args__ = (
        UniqueConstraint("attempt_id", "question_order", name="uq_attempt_question_order"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("mock_test_attempts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    question_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("theory_questions.id", ondelete="SET NULL"), nullable=True
    )
    question_order: Mapped[int] = mapped_column(Integer, nullable=False)
    question_text_snapshot: Mapped[str] = mapped_column(Text, nullable=False)
    category_snapshot: Mapped[str] = mapped_column(String(40), nullable=False)
    explanation_snapshot: Mapped[str] = mapped_column(Text, nullable=False)
    sign_svg_key_snapshot: Mapped[str | None] = mapped_column(String(60), nullable=True)
    # List of {"id": "<uuid-str>", "text": "..."} in shuffled display order
    options_snapshot: Mapped[list[dict]] = mapped_column(JSON, nullable=False)
    correct_option_id_snapshot: Mapped[str] = mapped_column(String(64), nullable=False)

    attempt: Mapped["MockTestAttempt"] = relationship("MockTestAttempt", back_populates="attempt_questions")


class MockTestAnswer(Base):
    __tablename__ = "mock_test_answers"
    __table_args__ = (
        UniqueConstraint("attempt_id", "attempt_question_id", name="uq_attempt_answer_question"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("mock_test_attempts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    attempt_question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("mock_test_attempt_questions.id", ondelete="CASCADE"), nullable=False
    )
    selected_option_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    answered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    attempt: Mapped["MockTestAttempt"] = relationship("MockTestAttempt", back_populates="answers")

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.app.core.constants import VehicleType
from backend.app.core.validators import clean_optional_str
from backend.app.modules.courses.models import PricingType
from backend.app.modules.enrollments.models import (
    CreditTransactionType,
    EnrollmentStatus,
)


class LearnerSummaryForEnrollment(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    phone: str
    preferred_vehicle: VehicleType
    has_learner_licence: bool
    status: str


class CourseSummaryForEnrollment(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    vehicle_type: VehicleType
    pricing_type: PricingType
    price: Decimal
    total_lessons: int | None = None
    duration_minutes: int
    extra_lesson_price: Decimal | None = None
    includes_pickup: bool
    includes_theory: bool
    simulator_sessions: int
    includes_licence_service: bool
    includes_rto_booking: bool
    includes_test_vehicle: bool
    requires_driving_licence: bool
    is_active: bool


class EnrollmentCreate(BaseModel):
    """Payload to enroll an existing learner in an active course."""

    model_config = ConfigDict(extra="forbid")

    learner_id: UUID
    course_id: UUID
    lesson_quantity: int | None = Field(
        default=None,
        gt=0,
        description="Required for PER_LESSON courses (number of lessons purchased).",
    )
    holds_driving_licence: bool = Field(
        default=False,
        description=(
            "Explicit declaration that the learner holds an existing permanent driving licence. "
            "Required for Refresher / licence-gated courses. Not verified against government RTO records."
        ),
    )
    enrollment_date: date | None = None
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("notes", mode="before")
    @classmethod
    def strip_notes(cls, value: object) -> object:
        if isinstance(value, str):
            return clean_optional_str(value)
        return value


class ExtraLessonsRequest(BaseModel):
    """Payload to allocate additional lesson credits to an enrollment."""

    model_config = ConfigDict(extra="forbid")

    quantity: int = Field(gt=0, le=200)
    unit_price: Decimal | None = Field(
        default=None,
        ge=0,
        max_digits=12,
        decimal_places=2,
        description="Required only if the course has no configured extra_lesson_price (and is not PER_LESSON).",
    )
    idempotency_key: str | None = Field(default=None, min_length=1, max_length=150)
    reactivate_if_completed: bool = Field(
        default=False,
        description="Explicitly reactivate a COMPLETED enrollment when adding extra lessons.",
    )
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("notes", "idempotency_key", mode="before")
    @classmethod
    def strip_optional(cls, value: object) -> object:
        if isinstance(value, str):
            return clean_optional_str(value)
        return value


class CreditSummaryResponse(BaseModel):
    """Derived lesson credit balance for an enrollment."""

    enrollment_id: UUID
    status: EnrollmentStatus
    total_lessons: int
    remaining_lessons: int
    reserved_lessons: int
    available_lessons: int
    consumed_lessons: int


class CreditTransactionResponse(BaseModel):
    """Append-only credit ledger transaction record."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    enrollment_id: UUID
    lesson_id: UUID | None = None
    transaction_type: CreditTransactionType
    quantity: int
    amount: Decimal | None = None
    idempotency_key: str
    notes: str | None = None
    created_at: datetime


class EnrollmentResponse(BaseModel):
    """Full enrollment record with snapshotted terms and computed credit counters."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    learner_id: UUID
    course_id: UUID
    agreed_price: Decimal
    vehicle_type: VehicleType
    duration_minutes: int
    total_lessons: int
    remaining_lessons: int
    reserved_lessons: int
    available_lessons: int
    consumed_lessons: int
    enrollment_date: date
    status: EnrollmentStatus
    notes: str | None = None
    created_at: datetime
    updated_at: datetime
    learner: LearnerSummaryForEnrollment | None = None
    course: CourseSummaryForEnrollment | None = None

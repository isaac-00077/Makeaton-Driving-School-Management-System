from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from backend.app.core.constants import VehicleType
from backend.app.core.validators import clean_optional_str
from backend.app.modules.licences.models import (
    DrivingTestStatus,
    GovernmentFeeStatus,
    LicenceApplicationStatus,
    ServiceMode,
)


class LicenceApplicationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    learner_id: UUID
    enrollment_id: UUID | None = None
    licence_category: VehicleType
    existing_ll_holder: bool = False
    external_reference: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("external_reference", "notes", mode="before")
    @classmethod
    def strip_opt(cls, value: object) -> object:
        return clean_optional_str(value) if isinstance(value, str) else value


class LicenceApplicationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: LicenceApplicationStatus | None = None
    external_reference: str | None = Field(default=None, max_length=100)
    status_reason: str | None = Field(default=None, max_length=1000)
    readiness_override_reason: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("external_reference", "status_reason", "readiness_override_reason", "notes", mode="before")
    @classmethod
    def strip_opt(cls, value: object) -> object:
        return clean_optional_str(value) if isinstance(value, str) else value


class LearnerLicenceUpsert(BaseModel):
    model_config = ConfigDict(extra="forbid")

    application_reference: str | None = Field(default=None, max_length=100)
    application_date: date | None = None
    licence_number: str = Field(min_length=3, max_length=80)
    issue_date: date
    expiry_date: date | None = Field(
        default=None,
        description="Official expiry date printed on the licence (defaults to +6 calendar months if omitted).",
    )
    issuing_authority: str | None = Field(default=None, max_length=120)
    document_id: UUID | None = None
    notes: str | None = Field(default=None, max_length=2000)


class LearnerLicenceResponse(BaseModel):
    id: UUID
    application_id: UUID
    learner_id: UUID
    licence_category: VehicleType
    application_reference: str | None = None
    application_date: date | None = None
    licence_number: str
    issue_date: date
    suggested_expiry_date: date
    expiry_date: date
    earliest_test_date: date
    issuing_authority: str | None = None
    document_id: UUID | None = None
    notes: str | None = None
    days_until_eligible: int
    days_until_expiry: int
    validity_status: str


class DrivingTestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    external_reference: str | None = Field(default=None, max_length=100)
    rto_centre: str = Field(min_length=2, max_length=150)
    appointment_time: AwareDatetime
    duration_minutes: int = Field(default=60, ge=15, le=240)
    instructor_id: UUID | None = None
    vehicle_id: UUID
    vehicle_override_reason: str | None = Field(default=None, max_length=1000)
    readiness_override_reason: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=2000)


class DrivingTestReschedule(BaseModel):
    model_config = ConfigDict(extra="forbid")

    appointment_time: AwareDatetime | None = None
    duration_minutes: int | None = Field(default=None, ge=15, le=240)
    instructor_id: UUID | None = None
    vehicle_id: UUID | None = None
    vehicle_override_reason: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=2000)


class DrivingTestResultRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    result: DrivingTestStatus
    examiner_feedback: str | None = Field(default=None, max_length=2000)
    failure_reason: str | None = Field(default=None, max_length=2000)
    recommended_extra_lessons: int = Field(default=0, ge=0, le=50)
    notes: str | None = Field(default=None, max_length=2000)


class DrivingTestResponse(BaseModel):
    id: UUID
    application_id: UUID
    learner_id: UUID
    enrollment_id: UUID | None = None
    external_reference: str | None = None
    rto_centre: str
    appointment_time: datetime
    end_time: datetime
    instructor_id: UUID | None = None
    instructor_name: str | None = None
    vehicle_id: UUID
    vehicle_label: str | None = None
    vehicle_override_reason: str | None = None
    attempt_number: int
    status: DrivingTestStatus
    result_date: datetime | None = None
    examiner_feedback: str | None = None
    failure_reason: str | None = None
    recommended_extra_lessons: int
    notes: str | None = None
    created_at: datetime


class PermanentLicenceCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    licence_number: str = Field(min_length=3, max_length=80)
    issue_date: date
    expiry_date: date | None = None
    issuing_authority: str | None = Field(default=None, max_length=120)
    document_id: UUID | None = None
    notes: str | None = Field(default=None, max_length=2000)


class PermanentLicenceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    application_id: UUID
    learner_id: UUID
    licence_number: str
    licence_category: VehicleType
    issue_date: date
    expiry_date: date | None = None
    issuing_authority: str | None = None
    document_id: UUID | None = None
    notes: str | None = None


class GovernmentFeeCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fee_type: str = Field(min_length=2, max_length=80)
    amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    payment_date: date | None = None
    receipt_reference: str | None = Field(default=None, max_length=100)
    payment_status: GovernmentFeeStatus = GovernmentFeeStatus.PENDING
    notes: str | None = Field(default=None, max_length=1000)


class GovernmentFeeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    application_id: UUID
    fee_type: str
    amount: Decimal
    payment_date: date | None = None
    receipt_reference: str | None = None
    payment_status: GovernmentFeeStatus
    notes: str | None = None
    created_at: datetime


class LicenceHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    previous_status: str | None = None
    new_status: str
    reason: str | None = None
    changed_by_user_id: UUID
    changed_at: datetime


class EligibilityResponse(BaseModel):
    application_id: UUID
    licence_category: VehicleType
    has_learner_licence: bool
    ll_issue_date: date | None = None
    earliest_test_date: date | None = None
    ll_expiry_date: date | None = None
    is_legally_eligible_today: bool
    days_until_eligible: int | None = None
    days_until_expiry: int | None = None
    validity_status: str
    documents_verified_count: int
    documents_pending_count: int
    completed_practical_lessons: int | None = None
    latest_readiness_status: str | None = None
    training_readiness_confirmed: bool
    warnings: list[str] = Field(default_factory=list)


class LicenceApplicationResponse(BaseModel):
    id: UUID
    learner_id: UUID
    learner_name: str | None = None
    enrollment_id: UUID | None = None
    course_name: str | None = None
    licence_category: VehicleType
    service_mode: ServiceMode
    status: LicenceApplicationStatus
    external_reference: str | None = None
    existing_ll_holder: bool
    readiness_override_reason: str | None = None
    notes: str | None = None
    created_at: datetime
    updated_at: datetime
    learner_licence: LearnerLicenceResponse | None = None
    permanent_licence: PermanentLicenceResponse | None = None
    driving_tests: list[DrivingTestResponse] = Field(default_factory=list)
    government_fees: list[GovernmentFeeResponse] = Field(default_factory=list)
    history: list[LicenceHistoryResponse] = Field(default_factory=list)

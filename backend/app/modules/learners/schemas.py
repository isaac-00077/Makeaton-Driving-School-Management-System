from datetime import date, datetime, time
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from backend.app.core.constants import InstructorGenderPreference, VehicleType
from backend.app.core.security import normalize_email
from backend.app.core.validators import (
    clean_optional_str,
    validate_birth_date,
    validate_nonempty_name,
    validate_phone_number,
)
from backend.app.modules.learners.models import LearnerStatus


class OriginalEnquirySummary(BaseModel):
    """Lightweight representation of the enquiry that originated a learner."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    source: str
    interested_vehicle: str
    trial_required: bool
    status: str
    notes: str | None = None
    created_at: datetime


class AssignedInstructorSummary(BaseModel):
    """Lightweight representation of a learner's assigned instructor."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    phone: str
    gender: str
    vehicle_qualification: str
    shift_start: time
    shift_end: time
    status: str


class AssignedVehicleSummary(BaseModel):
    """Lightweight representation of a learner's assigned vehicle."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    registration_number: str
    name: str
    vehicle_type: VehicleType
    model: str
    is_dual_control: bool
    status: str


class RecommendedInstructor(AssignedInstructorSummary):
    """Available instructor candidate annotated with preference match flags."""

    matches_gender: bool
    matches_shift: bool
    is_perfect_match: bool


class LearnerRecommendationsResponse(BaseModel):
    """Smart matching candidates for a specific learner."""

    learner_id: UUID
    instructors: list[RecommendedInstructor]
    vehicles: list[AssignedVehicleSummary]


class LearnerCreate(BaseModel):
    """Payload for direct learner registration (enquiry_id is intentionally disallowed)."""

    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=10, max_length=20)
    email: EmailStr | None = None
    date_of_birth: date | None = None
    address: str | None = Field(default=None, max_length=1000)
    preferred_vehicle: VehicleType
    preferred_time: time | None = None
    pickup_address: str | None = Field(default=None, max_length=1000)
    has_learner_licence: bool = False
    preferred_instructor_gender: InstructorGenderPreference | None = None
    notes: str | None = Field(default=None, max_length=2000)
    assigned_instructor_id: UUID | None = None
    assigned_vehicle_id: UUID | None = None

    @field_validator("full_name")
    @classmethod
    def check_name(cls, value: str) -> str:
        return validate_nonempty_name(value)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str) -> str:
        return validate_phone_number(value)

    @field_validator("email", mode="before")
    @classmethod
    def clean_email(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip()
            return normalize_email(cleaned) if cleaned else None
        return value

    @field_validator("date_of_birth")
    @classmethod
    def check_dob(cls, value: date | None) -> date | None:
        return validate_birth_date(value)

    @field_validator("address", "pickup_address", "notes", mode="before")
    @classmethod
    def strip_optional_text(cls, value: object) -> object:
        if isinstance(value, str):
            return clean_optional_str(value)
        return value


class LearnerUpdate(BaseModel):
    """Partial update payload for a learner profile or resource assignment."""

    model_config = ConfigDict(extra="forbid")

    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    phone: str | None = Field(default=None, min_length=10, max_length=20)
    email: EmailStr | None = None
    date_of_birth: date | None = None
    address: str | None = Field(default=None, max_length=1000)
    preferred_vehicle: VehicleType | None = None
    preferred_time: time | None = None
    pickup_address: str | None = Field(default=None, max_length=1000)
    has_learner_licence: bool | None = None
    preferred_instructor_gender: InstructorGenderPreference | None = None
    notes: str | None = Field(default=None, max_length=2000)
    assigned_instructor_id: UUID | None = None
    assigned_vehicle_id: UUID | None = None

    @field_validator("full_name")
    @classmethod
    def check_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return validate_nonempty_name(value)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return validate_phone_number(value)

    @field_validator("email", mode="before")
    @classmethod
    def clean_email(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip()
            return normalize_email(cleaned) if cleaned else None
        return value

    @field_validator("date_of_birth")
    @classmethod
    def check_dob(cls, value: date | None) -> date | None:
        return validate_birth_date(value)

    @field_validator("address", "pickup_address", "notes", mode="before")
    @classmethod
    def strip_optional_text(cls, value: object) -> object:
        if isinstance(value, str):
            return clean_optional_str(value)
        return value


class LearnerResponse(BaseModel):
    """Full learner response including optional enquiry and assigned resources."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    enquiry_id: UUID | None = None
    assigned_instructor_id: UUID | None = None
    assigned_vehicle_id: UUID | None = None
    full_name: str
    phone: str
    email: str | None = None
    date_of_birth: date | None = None
    address: str | None = None
    preferred_vehicle: VehicleType
    preferred_time: time | None = None
    pickup_address: str | None = None
    has_learner_licence: bool
    preferred_instructor_gender: InstructorGenderPreference | None = None
    status: LearnerStatus
    notes: str | None = None
    created_at: datetime
    updated_at: datetime
    enquiry: OriginalEnquirySummary | None = None
    assigned_instructor: AssignedInstructorSummary | None = None
    assigned_vehicle: AssignedVehicleSummary | None = None

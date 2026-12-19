from datetime import datetime
from decimal import Decimal
import re
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from backend.app.core.constants import VehicleType
from backend.app.core.validators import clean_optional_str
from backend.app.modules.courses.models import PricingType

CODE_REGEX = re.compile(r"^[A-Z0-9_]{2,50}$")


def _normalize_course_code(value: object) -> object:
    if isinstance(value, str):
        return value.strip().upper().replace(" ", "_").replace("-", "_")
    return value


class CourseCreate(BaseModel):
    """Payload for creating a new driving course."""

    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=2, max_length=50)
    name: str = Field(min_length=2, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    vehicle_type: VehicleType
    pricing_type: PricingType
    price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    total_lessons: int | None = Field(default=None, gt=0)
    duration_minutes: int = Field(gt=0)
    includes_pickup: bool = False
    includes_theory: bool = False
    simulator_sessions: int = Field(default=0, ge=0)
    includes_licence_service: bool = False
    includes_rto_booking: bool = False
    includes_test_vehicle: bool = False
    requires_driving_licence: bool = False
    extra_lesson_price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    is_active: bool = True

    @field_validator("code", mode="before")
    @classmethod
    def normalize_code(cls, value: object) -> object:
        return _normalize_course_code(value)

    @field_validator("code")
    @classmethod
    def validate_code(cls, value: str) -> str:
        if not CODE_REGEX.fullmatch(value):
            raise ValueError("Course code must contain 2–50 uppercase letters, digits, or underscores.")
        return value

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Course name must be at least 2 characters.")
        return cleaned

    @field_validator("description", mode="before")
    @classmethod
    def strip_desc(cls, value: object) -> object:
        if isinstance(value, str):
            return clean_optional_str(value)
        return value

    @model_validator(mode="after")
    def validate_pricing_lessons(self) -> "CourseCreate":
        if self.pricing_type == PricingType.PACKAGE and self.total_lessons is None:
            raise ValueError("PACKAGE courses require a positive total_lessons count.")
        return self


class CourseUpdate(BaseModel):
    """Partial update payload for an existing course."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    vehicle_type: VehicleType | None = None
    pricing_type: PricingType | None = None
    price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    total_lessons: int | None = Field(default=None, gt=0)
    duration_minutes: int | None = Field(default=None, gt=0)
    includes_pickup: bool | None = None
    includes_theory: bool | None = None
    simulator_sessions: int | None = Field(default=None, ge=0)
    includes_licence_service: bool | None = None
    includes_rto_booking: bool | None = None
    includes_test_vehicle: bool | None = None
    requires_driving_licence: bool | None = None
    extra_lesson_price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Course name must be at least 2 characters.")
        return cleaned

    @field_validator("description", mode="before")
    @classmethod
    def strip_desc(cls, value: object) -> object:
        if isinstance(value, str):
            return clean_optional_str(value)
        return value


class CourseResponse(BaseModel):
    """Full course representation returned by API endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    description: str | None = None
    vehicle_type: VehicleType
    pricing_type: PricingType
    price: Decimal
    total_lessons: int | None = None
    duration_minutes: int
    includes_pickup: bool
    includes_theory: bool
    simulator_sessions: int
    includes_licence_service: bool
    includes_rto_booking: bool
    includes_test_vehicle: bool
    requires_driving_licence: bool
    extra_lesson_price: Decimal | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime

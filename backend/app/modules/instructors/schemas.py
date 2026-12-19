"""Pydantic schemas for validating instructor requests and responses."""
from datetime import datetime, time
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from backend.app.modules.instructors.models import (
    Gender,
    InstructorStatus,
    VehicleQualification,
)


def _require_naive_local_time(value: time) -> time:
    """Shift times are daily local wall-clock times in Asia/Kolkata."""
    if value.tzinfo is not None:
        raise ValueError("Provide local time (IST) without a timezone offset, e.g. '06:00'.")
    return value


LocalTime = Annotated[time, AfterValidator(_require_naive_local_time)]
NameStr = Annotated[str, Field(min_length=1, max_length=100)]
PhoneStr = Annotated[str, Field(pattern=r"^\+?[0-9]{7,15}$")]
HourlyRate = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]


class InstructorCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    full_name: NameStr
    phone: PhoneStr
    gender: Gender
    vehicle_qualification: VehicleQualification
    shift_start: LocalTime
    shift_end: LocalTime
    hourly_rate: HourlyRate
    status: InstructorStatus = InstructorStatus.AVAILABLE


class InstructorUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    full_name: NameStr | None = None
    phone: PhoneStr | None = None
    gender: Gender | None = None
    vehicle_qualification: VehicleQualification | None = None
    shift_start: LocalTime | None = None
    shift_end: LocalTime | None = None
    hourly_rate: HourlyRate | None = None
    status: InstructorStatus | None = None


class InstructorRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    phone: str
    gender: Gender
    vehicle_qualification: VehicleQualification
    shift_start: time
    shift_end: time
    hourly_rate: Decimal
    status: InstructorStatus
    created_at: datetime
    updated_at: datetime

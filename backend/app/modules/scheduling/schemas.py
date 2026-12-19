from typing import Literal
from uuid import UUID
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

Status = Literal["SCHEDULED","IN_PROGRESS","COMPLETED","CANCELLED","CANCELLED_LATE","NO_SHOW"]
Origin = Literal["SCHOOL", "LEARNER"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Booking(Input):
    enrollment_id: UUID
    instructor_id: UUID
    vehicle_id: UUID
    start_time: AwareDatetime
    pickup_address: str | None = None
    notes: str | None = None


class Move(Input):
    origin: Origin = "LEARNER"
    instructor_id: UUID | None = None
    vehicle_id: UUID | None = None
    start_time: AwareDatetime | None = None

    @model_validator(mode="after")
    def changed(self):
        if not any((self.instructor_id, self.vehicle_id, self.start_time)):
            raise ValueError("Choose a time, instructor or vehicle.")
        return self


class Cancel(Input):
    origin: Origin
    reason: str = Field(min_length=1)


class Notes(Input):
    notes: str | None = None


class Completion(Notes):
    actual_duration_minutes: int | None = Field(default=None, ge=1, le=1440)

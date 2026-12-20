from enum import StrEnum
from typing import Generic, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class VehicleType(StrEnum):
    """Shared vehicle type values used across enquiries, learners, and future modules."""

    CAR = "CAR"
    SCOOTER = "SCOOTER"


class InstructorGenderPreference(StrEnum):
    """Preferred instructor gender options."""

    MALE = "MALE"
    FEMALE = "FEMALE"
    ANY = "ANY"


class UserRole(StrEnum):
    """Supported application user roles."""

    ADMIN = "ADMIN"
    LEARNER = "LEARNER"
    INSTRUCTOR = "INSTRUCTOR"
    PARENT = "PARENT"


class PaginatedResponse(BaseModel, Generic[T]):
    """Consistent paginated list response structure."""

    items: list[T]
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1)

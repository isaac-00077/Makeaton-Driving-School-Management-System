"""Pydantic schemas for validating vehicle requests and responses."""
from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field

from backend.app.core.constants import VehicleType
from backend.app.modules.vehicles.models import VehicleStatus


def _normalize_registration(value: object) -> object:
    """Turn 'mh 12-de 0001' into 'MH12DE0001' before checking uniqueness."""
    if isinstance(value, str):
        return value.upper().replace(" ", "").replace("-", "")
    return value


RegistrationStr = Annotated[
    str,
    BeforeValidator(_normalize_registration),
    Field(pattern=r"^[A-Z0-9]{3,20}$"),
]
TextStr = Annotated[str, Field(min_length=1, max_length=100)]
OdometerInt = Annotated[int, Field(ge=0, le=2_147_483_647)]


class VehicleCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    registration_number: RegistrationStr
    name: TextStr
    vehicle_type: VehicleType
    model: TextStr
    is_dual_control: bool
    status: VehicleStatus = VehicleStatus.AVAILABLE
    odometer: OdometerInt = 0


class VehicleUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    registration_number: RegistrationStr | None = None
    name: TextStr | None = None
    vehicle_type: VehicleType | None = None
    model: TextStr | None = None
    is_dual_control: bool | None = None
    status: VehicleStatus | None = None
    odometer: OdometerInt | None = None


class VehicleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    registration_number: str
    name: str
    vehicle_type: VehicleType
    model: str
    is_dual_control: bool
    status: VehicleStatus
    odometer: int
    created_at: datetime
    updated_at: datetime

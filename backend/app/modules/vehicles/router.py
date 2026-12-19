"""HTTP API routes for vehicles (protected by administrator authentication)."""
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.constants import VehicleType
from backend.app.core.dependencies import require_admin
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.vehicles import service
from backend.app.modules.vehicles.models import VehicleStatus
from backend.app.modules.vehicles.schemas import VehicleCreate, VehicleRead, VehicleUpdate

router = APIRouter(prefix="/vehicles", tags=["Vehicles"])


@router.post("", response_model=VehicleRead, status_code=status.HTTP_201_CREATED)
def create_vehicle(
    data: VehicleCreate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> VehicleRead:
    """Create a new vehicle record."""
    return VehicleRead.model_validate(service.create_vehicle(db, data))


@router.get("", response_model=list[VehicleRead])
def list_vehicles(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
    vehicle_status: VehicleStatus | None = Query(default=None, alias="status"),
    vehicle_type: VehicleType | None = Query(default=None),
    search: str | None = Query(default=None, max_length=100),
) -> list[VehicleRead]:
    """List vehicles with optional search, status, and vehicle type filters."""
    return [
        VehicleRead.model_validate(item)
        for item in service.list_vehicles(db, vehicle_status, vehicle_type, search)
    ]


@router.get("/{vehicle_id}", response_model=VehicleRead)
def get_vehicle(
    vehicle_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> VehicleRead:
    """Retrieve a single vehicle by UUID."""
    return VehicleRead.model_validate(service.get_vehicle(db, vehicle_id))


@router.patch("/{vehicle_id}", response_model=VehicleRead)
def update_vehicle(
    vehicle_id: UUID,
    data: VehicleUpdate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> VehicleRead:
    """Partially update a vehicle's details, odometer, or availability status."""
    return VehicleRead.model_validate(service.update_vehicle(db, vehicle_id, data))

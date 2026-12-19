"""HTTP API routes for vehicles."""
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db

from . import service
from .models import VehicleStatus, VehicleType
from .schemas import VehicleCreate, VehicleRead, VehicleUpdate

router = APIRouter(prefix="/vehicles", tags=["Vehicles"])


@router.post("", response_model=VehicleRead, status_code=status.HTTP_201_CREATED)
def create_vehicle(
    data: VehicleCreate,
    db: Session = Depends(get_db),
) -> VehicleRead:
    return service.create_vehicle(db, data)


@router.get("", response_model=list[VehicleRead])
def list_vehicles(
    vehicle_status: VehicleStatus | None = Query(default=None, alias="status"),
    vehicle_type: VehicleType | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[VehicleRead]:
    return service.list_vehicles(db, vehicle_status, vehicle_type)


@router.get("/{vehicle_id}", response_model=VehicleRead)
def get_vehicle(
    vehicle_id: UUID,
    db: Session = Depends(get_db),
) -> VehicleRead:
    return service.get_vehicle(db, vehicle_id)


@router.patch("/{vehicle_id}", response_model=VehicleRead)
def update_vehicle(
    vehicle_id: UUID,
    data: VehicleUpdate,
    db: Session = Depends(get_db),
) -> VehicleRead:
    return service.update_vehicle(db, vehicle_id, data)

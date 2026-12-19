"""Business logic for managing training vehicles."""
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import Vehicle, VehicleStatus, VehicleType
from .schemas import VehicleCreate, VehicleUpdate


def list_vehicles(
    db: Session,
    vehicle_status: VehicleStatus | None = None,
    vehicle_type: VehicleType | None = None,
) -> list[Vehicle]:
    """Return vehicles sorted by name, optionally filtered by status or type."""
    query = select(Vehicle).order_by(Vehicle.name, Vehicle.id)
    if vehicle_status is not None:
        query = query.where(Vehicle.status == vehicle_status)
    if vehicle_type is not None:
        query = query.where(Vehicle.vehicle_type == vehicle_type)
    return list(db.scalars(query).all())


def get_vehicle(db: Session, vehicle_id: UUID) -> Vehicle:
    """Fetch one vehicle by UUID or raise 404."""
    vehicle = db.get(Vehicle, vehicle_id)
    if vehicle is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vehicle not found.",
        )
    return vehicle


def _save(db: Session, vehicle: Vehicle) -> Vehicle:
    """Commit the vehicle and convert duplicate registration errors into 409."""
    db.add(vehicle)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A vehicle with this registration number already exists.",
        ) from exc
    db.refresh(vehicle)
    return vehicle


def create_vehicle(db: Session, data: VehicleCreate) -> Vehicle:
    vehicle = Vehicle(**data.model_dump())
    return _save(db, vehicle)


def update_vehicle(
    db: Session,
    vehicle_id: UUID,
    data: VehicleUpdate,
) -> Vehicle:
    vehicle = get_vehicle(db, vehicle_id)
    changes = data.model_dump(exclude_unset=True)
    if not changes or any(value is None for value in changes.values()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide at least one non-null field to update.",
        )
    for field, value in changes.items():
        setattr(vehicle, field, value)
    return _save(db, vehicle)

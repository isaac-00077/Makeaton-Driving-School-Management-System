"""Business logic for managing training vehicles."""
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.core.constants import VehicleType
from backend.app.core.exceptions import ConflictError, NotFoundError
from backend.app.modules.vehicles.models import Vehicle, VehicleStatus
from backend.app.modules.vehicles.schemas import VehicleCreate, VehicleUpdate


def list_vehicles(
    db: Session,
    vehicle_status: VehicleStatus | None = None,
    vehicle_type: VehicleType | None = None,
    search: str | None = None,
) -> list[Vehicle]:
    """Return vehicles sorted by name, optionally filtered by status, type, or search."""
    query = select(Vehicle).order_by(Vehicle.name, Vehicle.id)

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.where(
            or_(
                Vehicle.name.ilike(term),
                Vehicle.model.ilike(term),
                Vehicle.registration_number.ilike(term),
            )
        )

    if vehicle_status is not None:
        query = query.where(Vehicle.status == vehicle_status.value)

    if vehicle_type is not None:
        query = query.where(Vehicle.vehicle_type == vehicle_type.value)

    return list(db.scalars(query).all())


def get_vehicle(db: Session, vehicle_id: UUID) -> Vehicle:
    """Fetch one vehicle by UUID or raise 404."""
    vehicle = db.get(Vehicle, vehicle_id)
    if vehicle is None:
        raise NotFoundError("Vehicle not found.")
    return vehicle


def _save(db: Session, vehicle: Vehicle) -> Vehicle:
    """Commit the vehicle and convert duplicate registration errors into 409."""
    db.add(vehicle)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("A vehicle with this registration number already exists.") from exc
    db.refresh(vehicle)
    return vehicle


def create_vehicle(db: Session, data: VehicleCreate) -> Vehicle:
    vehicle = Vehicle(
        registration_number=data.registration_number,
        name=data.name,
        vehicle_type=data.vehicle_type.value,
        model=data.model,
        is_dual_control=data.is_dual_control,
        status=data.status.value,
        odometer=data.odometer,
    )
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
        if field in ("vehicle_type", "status") and hasattr(value, "value"):
            setattr(vehicle, field, value.value)
        else:
            setattr(vehicle, field, value)
    return _save(db, vehicle)

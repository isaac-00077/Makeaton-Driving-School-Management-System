"""Business logic for managing instructors."""
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from backend.app.core.exceptions import NotFoundError
from backend.app.modules.instructors.models import (
    Instructor,
    InstructorStatus,
    VehicleQualification,
)
from backend.app.modules.instructors.schemas import InstructorCreate, InstructorUpdate


def list_instructors(
    db: Session,
    instructor_status: InstructorStatus | None = None,
    qualification: VehicleQualification | None = None,
    search: str | None = None,
) -> list[Instructor]:
    """Return instructors sorted by name, optionally filtered by availability, type, or search."""
    query = select(Instructor).order_by(Instructor.full_name, Instructor.id)

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.where(or_(Instructor.full_name.ilike(term), Instructor.phone.ilike(term)))

    if instructor_status is not None:
        query = query.where(Instructor.status == instructor_status.value)

    if qualification is not None:
        if qualification == VehicleQualification.BOTH:
            query = query.where(
                Instructor.vehicle_qualification == VehicleQualification.BOTH.value
            )
        else:
            # An instructor qualified for BOTH can teach CAR or SCOOTER too.
            query = query.where(
                Instructor.vehicle_qualification.in_(
                    [qualification.value, VehicleQualification.BOTH.value]
                )
            )
    return list(db.scalars(query).all())


def get_instructor(db: Session, instructor_id: UUID) -> Instructor:
    """Fetch one instructor by UUID or raise 404."""
    instructor = db.get(Instructor, instructor_id)
    if instructor is None:
        raise NotFoundError("Instructor not found.")
    return instructor


def _save(db: Session, instructor: Instructor) -> Instructor:
    """Validate shift ordering and commit the instructor row."""
    if instructor.shift_start >= instructor.shift_end:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="shift_end must be after shift_start.",
        )
    db.add(instructor)
    db.commit()
    db.refresh(instructor)
    return instructor


def create_instructor(db: Session, data: InstructorCreate) -> Instructor:
    instructor = Instructor(
        full_name=data.full_name,
        phone=data.phone,
        gender=data.gender.value,
        vehicle_qualification=data.vehicle_qualification.value,
        shift_start=data.shift_start,
        shift_end=data.shift_end,
        hourly_rate=data.hourly_rate,
        status=data.status.value,
    )
    return _save(db, instructor)


def update_instructor(
    db: Session,
    instructor_id: UUID,
    data: InstructorUpdate,
) -> Instructor:
    instructor = get_instructor(db, instructor_id)
    changes = data.model_dump(exclude_unset=True)
    if not changes or any(value is None for value in changes.values()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide at least one non-null field to update.",
        )
    for field, value in changes.items():
        if field in ("gender", "vehicle_qualification", "status") and hasattr(value, "value"):
            setattr(instructor, field, value.value)
        else:
            setattr(instructor, field, value)
    return _save(db, instructor)

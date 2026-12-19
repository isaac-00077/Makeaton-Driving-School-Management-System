"""Business logic for managing instructors."""
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Instructor, InstructorStatus, VehicleQualification
from .schemas import InstructorCreate, InstructorUpdate


def list_instructors(
    db: Session,
    instructor_status: InstructorStatus | None = None,
    qualification: VehicleQualification | None = None,
) -> list[Instructor]:
    """Return instructors sorted by name, optionally filtered by availability/type."""
    query = select(Instructor).order_by(Instructor.full_name, Instructor.id)
    if instructor_status is not None:
        query = query.where(Instructor.status == instructor_status)
    if qualification is not None:
        if qualification == VehicleQualification.BOTH:
            query = query.where(Instructor.vehicle_qualification == VehicleQualification.BOTH)
        else:
            # An instructor qualified for BOTH can teach CAR or SCOOTER too.
            query = query.where(
                Instructor.vehicle_qualification.in_([qualification, VehicleQualification.BOTH])
            )
    return list(db.scalars(query).all())


def get_instructor(db: Session, instructor_id: UUID) -> Instructor:
    """Fetch one instructor by UUID or raise 404."""
    instructor = db.get(Instructor, instructor_id)
    if instructor is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Instructor not found.",
        )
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
    instructor = Instructor(**data.model_dump())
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
        setattr(instructor, field, value)
    return _save(db, instructor)

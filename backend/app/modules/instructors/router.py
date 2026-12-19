"""HTTP API routes for instructors."""
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db

from . import service
from .models import InstructorStatus, VehicleQualification
from .schemas import InstructorCreate, InstructorRead, InstructorUpdate

router = APIRouter(prefix="/instructors", tags=["Instructors"])


@router.post("", response_model=InstructorRead, status_code=status.HTTP_201_CREATED)
def create_instructor(
    data: InstructorCreate,
    db: Session = Depends(get_db),
) -> InstructorRead:
    return service.create_instructor(db, data)


@router.get("", response_model=list[InstructorRead])
def list_instructors(
    instructor_status: InstructorStatus | None = Query(default=None, alias="status"),
    vehicle_qualification: VehicleQualification | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[InstructorRead]:
    return service.list_instructors(db, instructor_status, vehicle_qualification)


@router.get("/{instructor_id}", response_model=InstructorRead)
def get_instructor(
    instructor_id: UUID,
    db: Session = Depends(get_db),
) -> InstructorRead:
    return service.get_instructor(db, instructor_id)


@router.patch("/{instructor_id}", response_model=InstructorRead)
def update_instructor(
    instructor_id: UUID,
    data: InstructorUpdate,
    db: Session = Depends(get_db),
) -> InstructorRead:
    return service.update_instructor(db, instructor_id, data)

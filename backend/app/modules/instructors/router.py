"""HTTP API routes for instructors (protected by administrator authentication)."""
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.dependencies import require_admin
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.instructors import service
from backend.app.modules.instructors.models import InstructorStatus, VehicleQualification
from backend.app.modules.instructors.schemas import (
    InstructorCreate,
    InstructorRead,
    InstructorUpdate,
)

router = APIRouter(prefix="/instructors", tags=["Instructors"])


@router.post("", response_model=InstructorRead, status_code=status.HTTP_201_CREATED)
def create_instructor(
    data: InstructorCreate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> InstructorRead:
    """Create a new instructor record."""
    return InstructorRead.model_validate(service.create_instructor(db, data))


@router.get("", response_model=list[InstructorRead])
def list_instructors(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
    instructor_status: InstructorStatus | None = Query(default=None, alias="status"),
    vehicle_qualification: VehicleQualification | None = Query(default=None),
    search: str | None = Query(default=None, max_length=100),
) -> list[InstructorRead]:
    """List instructors with optional search, availability status, and qualification filters."""
    return [
        InstructorRead.model_validate(item)
        for item in service.list_instructors(db, instructor_status, vehicle_qualification, search)
    ]


@router.get("/{instructor_id}", response_model=InstructorRead)
def get_instructor(
    instructor_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> InstructorRead:
    """Retrieve a single instructor by UUID."""
    return InstructorRead.model_validate(service.get_instructor(db, instructor_id))


@router.patch("/{instructor_id}", response_model=InstructorRead)
def update_instructor(
    instructor_id: UUID,
    data: InstructorUpdate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> InstructorRead:
    """Partially update an instructor's profile or availability status."""
    return InstructorRead.model_validate(service.update_instructor(db, instructor_id, data))

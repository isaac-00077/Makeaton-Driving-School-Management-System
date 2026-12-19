from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.constants import PaginatedResponse, VehicleType
from backend.app.core.dependencies import require_admin
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.courses.models import PricingType
from backend.app.modules.courses.schemas import (
    CourseCreate,
    CourseResponse,
    CourseUpdate,
)
from backend.app.modules.courses.service import (
    activate_course,
    create_course,
    deactivate_course,
    get_course_or_404,
    list_courses,
    update_course,
)

router = APIRouter(prefix="/courses", tags=["Courses"])


@router.post("", response_model=CourseResponse, status_code=status.HTTP_201_CREATED)
def create_course_endpoint(
    payload: CourseCreate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> CourseResponse:
    """Create a new driving course."""
    return CourseResponse.model_validate(create_course(db, payload))


@router.get("", response_model=PaginatedResponse[CourseResponse])
def list_courses_endpoint(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
    search: str | None = Query(default=None, max_length=100),
    vehicle_type: VehicleType | None = Query(default=None),
    pricing_type: PricingType | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> PaginatedResponse[CourseResponse]:
    """List courses with optional search, filtering, and pagination."""
    items, total = list_courses(
        db,
        search=search,
        vehicle_type=vehicle_type,
        pricing_type=pricing_type,
        is_active=is_active,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=[CourseResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{course_id}", response_model=CourseResponse)
def get_course_endpoint(
    course_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> CourseResponse:
    """Retrieve a single course by UUID."""
    return CourseResponse.model_validate(get_course_or_404(db, course_id))


@router.patch("/{course_id}", response_model=CourseResponse)
def update_course_endpoint(
    course_id: UUID,
    payload: CourseUpdate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> CourseResponse:
    """Update a course configuration without changing existing enrollment snapshots."""
    return CourseResponse.model_validate(update_course(db, course_id, payload))


@router.patch("/{course_id}/activate", response_model=CourseResponse)
def activate_course_endpoint(
    course_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> CourseResponse:
    """Activate a course so it can accept new enrollments."""
    return CourseResponse.model_validate(activate_course(db, course_id))


@router.patch("/{course_id}/deactivate", response_model=CourseResponse)
def deactivate_course_endpoint(
    course_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> CourseResponse:
    """Deactivate a course without deleting historical enrollments."""
    return CourseResponse.model_validate(deactivate_course(db, course_id))

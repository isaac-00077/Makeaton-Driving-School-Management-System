from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.constants import PaginatedResponse
from backend.app.core.dependencies import require_admin
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.enrollments.models import EnrollmentStatus
from backend.app.modules.enrollments.schemas import (
    CreditSummaryResponse,
    CreditTransactionResponse,
    EnrollmentCreate,
    EnrollmentResponse,
    ExtraLessonsRequest,
)
from backend.app.modules.enrollments.service import (
    allocate_extra_lessons,
    cancel_enrollment,
    complete_enrollment,
    create_enrollment,
    get_credit_summary,
    get_enrollment_or_404,
    list_credit_transactions,
    list_enrollments,
    list_learner_enrollments,
)

router = APIRouter(tags=["Enrollments"])


@router.post(
    "/enrollments",
    response_model=EnrollmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_enrollment_endpoint(
    payload: EnrollmentCreate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> EnrollmentResponse:
    """Enroll an existing learner into an active course and allocate initial credits."""
    enrollment = create_enrollment(db, payload)
    return EnrollmentResponse.model_validate(enrollment)


@router.get("/enrollments", response_model=PaginatedResponse[EnrollmentResponse])
def list_enrollments_endpoint(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
    search: str | None = Query(default=None, max_length=100),
    course_id: UUID | None = Query(default=None),
    learner_id: UUID | None = Query(default=None),
    status_filter: EnrollmentStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> PaginatedResponse[EnrollmentResponse]:
    """List enrollments with optional search, course/learner/status filters, and pagination."""
    items, total = list_enrollments(
        db,
        search=search,
        course_id=course_id,
        learner_id=learner_id,
        status=status_filter,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=[EnrollmentResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/enrollments/{enrollment_id}", response_model=EnrollmentResponse)
def get_enrollment_endpoint(
    enrollment_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> EnrollmentResponse:
    """Retrieve full details for a single enrollment."""
    return EnrollmentResponse.model_validate(get_enrollment_or_404(db, enrollment_id))


@router.get(
    "/learners/{learner_id}/enrollments",
    response_model=list[EnrollmentResponse],
)
def list_learner_enrollments_endpoint(
    learner_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> list[EnrollmentResponse]:
    """List all historical and active enrollments for a specific learner."""
    return [
        EnrollmentResponse.model_validate(item)
        for item in list_learner_enrollments(db, learner_id)
    ]


@router.get(
    "/enrollments/{enrollment_id}/credits",
    response_model=CreditSummaryResponse,
)
def get_enrollment_credits_endpoint(
    enrollment_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> CreditSummaryResponse:
    """Return allocated, remaining, reserved, available, and consumed lesson credits."""
    return get_credit_summary(db, enrollment_id)


@router.get(
    "/enrollments/{enrollment_id}/credit-transactions",
    response_model=list[CreditTransactionResponse],
)
def list_credit_transactions_endpoint(
    enrollment_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> list[CreditTransactionResponse]:
    """Return the append-only lesson credit transaction ledger for an enrollment."""
    return [
        CreditTransactionResponse.model_validate(txn)
        for txn in list_credit_transactions(db, enrollment_id)
    ]


@router.post(
    "/enrollments/{enrollment_id}/extra-lessons",
    response_model=EnrollmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def allocate_extra_lessons_endpoint(
    enrollment_id: UUID,
    payload: ExtraLessonsRequest,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> EnrollmentResponse:
    """Allocate additional lesson credits and record an EXTRA_ALLOCATION ledger entry."""
    enrollment, _ = allocate_extra_lessons(db, enrollment_id, payload)
    return EnrollmentResponse.model_validate(enrollment)


@router.patch(
    "/enrollments/{enrollment_id}/cancel",
    response_model=EnrollmentResponse,
)
def cancel_enrollment_endpoint(
    enrollment_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> EnrollmentResponse:
    """Cancel an active enrollment when no lessons remain reserved."""
    return EnrollmentResponse.model_validate(cancel_enrollment(db, enrollment_id))


@router.patch(
    "/enrollments/{enrollment_id}/complete",
    response_model=EnrollmentResponse,
)
def complete_enrollment_endpoint(
    enrollment_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> EnrollmentResponse:
    """Mark an active enrollment complete once all credits are consumed and none are reserved."""
    return EnrollmentResponse.model_validate(complete_enrollment(db, enrollment_id))

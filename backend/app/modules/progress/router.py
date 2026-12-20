from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.constants import VehicleType
from backend.app.core.dependencies import require_admin
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.progress import service
from backend.app.modules.progress.schemas import (
    AssessmentCreate,
    AssessmentResponse,
    AssessmentUpdate,
    EnrollmentProgressResponse,
    ReadinessCreate,
    ReadinessResponse,
    SkillResponse,
    TrainingSessionCreate,
    TrainingSessionResponse,
    TrainingSessionUpdate,
)

router = APIRouter(tags=["Lesson Progress & Assessments"])
DB = Annotated[Session, Depends(get_db)]
Admin = Annotated[User, Depends(require_admin)]


@router.get("/skills", response_model=list[SkillResponse])
def get_skills(
    db: DB,
    _: Admin,
    vehicle_type: VehicleType | None = Query(default=None),
    include_inactive: bool = Query(default=False),
) -> list[SkillResponse]:
    """List configurable practical driving skills."""
    return [SkillResponse.model_validate(s) for s in service.list_skills(db, vehicle_type, include_inactive)]


@router.post("/lessons/{lesson_id}/assessment", response_model=AssessmentResponse, status_code=status.HTTP_201_CREATED)
def create_assessment(
    lesson_id: UUID,
    payload: AssessmentCreate,
    db: DB,
    admin: Admin,
) -> AssessmentResponse:
    """Record instructor feedback and skill ratings for a completed lesson."""
    return service.create_lesson_assessment(db, lesson_id, payload, admin.id)


@router.get("/lessons/{lesson_id}/assessment", response_model=AssessmentResponse)
def get_assessment(lesson_id: UUID, db: DB, _: Admin) -> AssessmentResponse:
    return service.get_lesson_assessment(db, lesson_id)


@router.patch("/lessons/{lesson_id}/assessment", response_model=AssessmentResponse)
def update_assessment(lesson_id: UUID, payload: AssessmentUpdate, db: DB, _: Admin) -> AssessmentResponse:
    return service.update_lesson_assessment(db, lesson_id, payload)


@router.get("/enrollments/{enrollment_id}/progress", response_model=EnrollmentProgressResponse)
def get_progress(enrollment_id: UUID, db: DB, _: Admin) -> EnrollmentProgressResponse:
    return service.get_enrollment_progress(db, enrollment_id)


@router.get("/enrollments/{enrollment_id}/assessments", response_model=list[AssessmentResponse])
def get_enrollment_assessments(enrollment_id: UUID, db: DB, _: Admin) -> list[AssessmentResponse]:
    return service.list_enrollment_assessments(db, enrollment_id)


@router.post("/enrollments/{enrollment_id}/readiness", response_model=ReadinessResponse, status_code=status.HTTP_201_CREATED)
def create_readiness(
    enrollment_id: UUID,
    payload: ReadinessCreate,
    db: DB,
    admin: Admin,
) -> ReadinessResponse:
    return service.record_readiness(db, enrollment_id, payload, admin.id)


@router.get("/enrollments/{enrollment_id}/readiness", response_model=list[ReadinessResponse])
def get_readiness(enrollment_id: UUID, db: DB, _: Admin) -> list[ReadinessResponse]:
    return service.list_readiness_history(db, enrollment_id)


@router.post("/enrollments/{enrollment_id}/training-sessions", response_model=TrainingSessionResponse, status_code=status.HTTP_201_CREATED)
def create_training_session(
    enrollment_id: UUID,
    payload: TrainingSessionCreate,
    db: DB,
    admin: Admin,
) -> TrainingSessionResponse:
    return service.create_training_session(db, enrollment_id, payload, admin.id)


@router.get("/enrollments/{enrollment_id}/training-sessions", response_model=list[TrainingSessionResponse])
def get_training_sessions(enrollment_id: UUID, db: DB, _: Admin) -> list[TrainingSessionResponse]:
    return service.list_training_sessions(db, enrollment_id)


@router.patch("/training-sessions/{session_id}", response_model=TrainingSessionResponse)
def update_training_session(
    session_id: UUID,
    payload: TrainingSessionUpdate,
    db: DB,
    _: Admin,
) -> TrainingSessionResponse:
    return service.update_training_session(db, session_id, payload)

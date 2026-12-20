from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.dependencies import (
    assert_can_access_learner,
    get_current_user,
    require_admin,
    require_learner,
)
from backend.app.core.exceptions import ForbiddenError
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.theory import service
from backend.app.modules.theory.models import (
    AttemptStatus,
    TheoryCategory,
    TheoryVehicleApplicability,
)
from backend.app.modules.theory.schemas import (
    AttemptActiveResponse,
    AttemptAnswersUpdate,
    AttemptResultResponse,
    AttemptStartRequest,
    AttemptSummaryResponse,
    MockTestCreate,
    MockTestResponse,
    TheoryQuestionCreate,
    TheoryQuestionResponse,
    TheoryQuestionUpdate,
)

router = APIRouter(tags=["Theory & Mock Tests"])
DB = Annotated[Session, Depends(get_db)]
Admin = Annotated[User, Depends(require_admin)]
LearnerUser = Annotated[User, Depends(require_learner)]
CurrentUser = Annotated[User, Depends(get_current_user)]


@router.get("/theory/questions", response_model=list[TheoryQuestionResponse])
def get_questions(
    db: DB,
    _: Admin,
    category: TheoryCategory | None = Query(default=None),
    vehicle_applicability: TheoryVehicleApplicability | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    search: str | None = Query(default=None, max_length=100),
) -> list[TheoryQuestionResponse]:
    return [
        TheoryQuestionResponse.model_validate(q)
        for q in service.list_questions(
            db,
            category=category,
            vehicle_applicability=vehicle_applicability,
            is_active=is_active,
            search=search,
        )
    ]


@router.post("/theory/questions", response_model=TheoryQuestionResponse, status_code=status.HTTP_201_CREATED)
def create_question(payload: TheoryQuestionCreate, db: DB, _: Admin) -> TheoryQuestionResponse:
    return TheoryQuestionResponse.model_validate(service.create_question(db, payload))


@router.patch("/theory/questions/{question_id}", response_model=TheoryQuestionResponse)
def update_question(
    question_id: UUID, payload: TheoryQuestionUpdate, db: DB, _: Admin
) -> TheoryQuestionResponse:
    return TheoryQuestionResponse.model_validate(service.update_question(db, question_id, payload))


@router.get("/theory/tests", response_model=list[MockTestResponse])
def get_tests(db: DB, _: Admin) -> list[MockTestResponse]:
    return [MockTestResponse.model_validate(t) for t in service.list_mock_tests(db)]


@router.post("/theory/tests", response_model=MockTestResponse, status_code=status.HTTP_201_CREATED)
def create_test(payload: MockTestCreate, db: DB, _: Admin) -> MockTestResponse:
    return MockTestResponse.model_validate(service.create_mock_test(db, payload))


@router.get("/theory/attempts", response_model=list[AttemptSummaryResponse])
def list_attempts(
    db: DB,
    _: Admin,
    learner_id: UUID | None = Query(default=None),
    attempt_status: AttemptStatus | None = Query(default=None, alias="status"),
    limit: int = Query(default=100, ge=1, le=500),
) -> list[AttemptSummaryResponse]:
    """Admin-only view of all learners' mock test attempts."""
    return service.list_all_attempts(db, learner_id=learner_id, status=attempt_status, limit=limit)


@router.post("/theory/attempts/start", response_model=AttemptActiveResponse, status_code=status.HTTP_201_CREATED)
def start_attempt(payload: AttemptStartRequest, db: DB, learner_user: LearnerUser) -> AttemptActiveResponse:
    """Only learners can start a mock test attempt for themselves."""
    if payload.learner_id is not None and payload.learner_id != learner_user.learner_id:
        raise ForbiddenError("You can only start a mock test for your own learner account.")
    payload.learner_id = learner_user.learner_id
    return service.start_attempt(db, payload, learner_user.id)


@router.get("/theory/attempts/{attempt_id}", response_model=AttemptActiveResponse)
def get_attempt(attempt_id: UUID, db: DB, current_user: CurrentUser) -> AttemptActiveResponse:
    owner_id = service.get_attempt_learner_id(db, attempt_id)
    assert_can_access_learner(db, current_user, owner_id, allow_parent=False)
    return service.get_attempt_active(db, attempt_id)


@router.put("/theory/attempts/{attempt_id}/answers", response_model=AttemptActiveResponse)
def put_answers(
    attempt_id: UUID, payload: AttemptAnswersUpdate, db: DB, learner_user: LearnerUser
) -> AttemptActiveResponse:
    """Only the owning learner can save answers on an active mock test."""
    owner_id = service.get_attempt_learner_id(db, attempt_id)
    if owner_id != learner_user.learner_id:
        raise ForbiddenError("You can only answer your own mock test attempt.")
    return service.save_answers(db, attempt_id, payload)


@router.post("/theory/attempts/{attempt_id}/submit", response_model=AttemptResultResponse)
def submit_attempt(attempt_id: UUID, db: DB, learner_user: LearnerUser) -> AttemptResultResponse:
    """Only the owning learner can submit their mock test attempt."""
    owner_id = service.get_attempt_learner_id(db, attempt_id)
    if owner_id != learner_user.learner_id:
        raise ForbiddenError("You can only submit your own mock test attempt.")
    return service.submit_attempt(db, attempt_id)


@router.get("/theory/attempts/{attempt_id}/results", response_model=AttemptResultResponse)
def get_results(attempt_id: UUID, db: DB, current_user: CurrentUser) -> AttemptResultResponse:
    """Admins, owning learners, and linked parents can view submitted mock test results."""
    owner_id = service.get_attempt_learner_id(db, attempt_id)
    assert_can_access_learner(db, current_user, owner_id, allow_parent=True)
    return service.get_attempt_results(db, attempt_id)


@router.get("/learners/{learner_id}/theory-attempts", response_model=list[AttemptSummaryResponse])
def get_learner_attempts(learner_id: UUID, db: DB, current_user: CurrentUser) -> list[AttemptSummaryResponse]:
    assert_can_access_learner(db, current_user, learner_id, allow_parent=True)
    return service.list_learner_attempts(db, learner_id)

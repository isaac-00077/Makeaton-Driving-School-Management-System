from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.constants import PaginatedResponse, VehicleType
from backend.app.core.dependencies import require_admin
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.learners.models import LearnerStatus
from backend.app.modules.learners.schemas import (
    LearnerCreate,
    LearnerRecommendationsResponse,
    LearnerResponse,
    LearnerUpdate,
)
from backend.app.modules.learners.service import (
    create_learner,
    deactivate_learner,
    get_learner_or_404,
    get_learner_recommendations,
    list_learners,
    reactivate_learner,
    update_learner,
)

router = APIRouter(prefix="/learners", tags=["Learners"])


@router.post("", response_model=LearnerResponse, status_code=status.HTTP_201_CREATED)
def register_learner(
    payload: LearnerCreate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> LearnerResponse:
    """Directly register a new learner."""
    learner = create_learner(db, payload)
    return LearnerResponse.model_validate(learner)


@router.get("", response_model=PaginatedResponse[LearnerResponse])
def get_learners(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
    search: str | None = Query(default=None, max_length=100),
    status_filter: LearnerStatus | None = Query(default=None, alias="status"),
    vehicle_type: VehicleType | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> PaginatedResponse[LearnerResponse]:
    """List learners with optional search, filters, and pagination."""
    items, total = list_learners(
        db,
        search=search,
        status=status_filter,
        vehicle_type=vehicle_type,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=[LearnerResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{learner_id}", response_model=LearnerResponse)
def get_learner(
    learner_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> LearnerResponse:
    """Retrieve an individual learner profile."""
    learner = get_learner_or_404(db, learner_id)
    return LearnerResponse.model_validate(learner)


@router.get("/{learner_id}/recommendations", response_model=LearnerRecommendationsResponse)
def get_learner_recommendations_endpoint(
    learner_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> LearnerRecommendationsResponse:
    """Return available instructors and vehicles matched to a learner's preferences."""
    return get_learner_recommendations(db, learner_id)


@router.patch("/{learner_id}", response_model=LearnerResponse)
def patch_learner(
    learner_id: UUID,
    payload: LearnerUpdate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> LearnerResponse:
    """Partially update an existing learner profile or resource assignments."""
    learner = update_learner(db, learner_id, payload)
    return LearnerResponse.model_validate(learner)


@router.patch("/{learner_id}/deactivate", response_model=LearnerResponse)
def deactivate_learner_endpoint(
    learner_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> LearnerResponse:
    """Deactivate a learner without deleting history."""
    learner = deactivate_learner(db, learner_id)
    return LearnerResponse.model_validate(learner)


@router.patch("/{learner_id}/reactivate", response_model=LearnerResponse)
def reactivate_learner_endpoint(
    learner_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> LearnerResponse:
    """Reactivate an inactive learner."""
    learner = reactivate_learner(db, learner_id)
    return LearnerResponse.model_validate(learner)

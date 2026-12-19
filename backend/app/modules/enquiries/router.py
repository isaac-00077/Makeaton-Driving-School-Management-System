from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.constants import PaginatedResponse, VehicleType
from backend.app.core.dependencies import require_admin
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.enquiries.models import EnquirySource, EnquiryStatus
from backend.app.modules.enquiries.schemas import (
    EnquiryCreate,
    EnquiryResponse,
    EnquiryUpdate,
)
from backend.app.modules.enquiries.service import (
    convert_enquiry_to_learner,
    create_enquiry,
    get_enquiry_or_404,
    list_enquiries,
    serialize_enquiry,
    update_enquiry,
)
from backend.app.modules.learners.schemas import LearnerResponse

router = APIRouter(prefix="/enquiries", tags=["Enquiries"])


@router.post("", response_model=EnquiryResponse, status_code=status.HTTP_201_CREATED)
def create_enquiry_endpoint(
    payload: EnquiryCreate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> EnquiryResponse:
    """Create a new enquiry with status initialized to NEW."""
    enquiry = create_enquiry(db, payload)
    return serialize_enquiry(enquiry)


@router.get("", response_model=PaginatedResponse[EnquiryResponse])
def list_enquiries_endpoint(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
    search: str | None = Query(default=None, max_length=100),
    status_filter: EnquiryStatus | None = Query(default=None, alias="status"),
    source: EnquirySource | None = Query(default=None),
    vehicle_type: VehicleType | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> PaginatedResponse[EnquiryResponse]:
    """List enquiries with optional search, filters, and pagination."""
    items, total = list_enquiries(
        db,
        search=search,
        status=status_filter,
        source=source,
        vehicle_type=vehicle_type,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=[serialize_enquiry(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{enquiry_id}", response_model=EnquiryResponse)
def get_enquiry_endpoint(
    enquiry_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> EnquiryResponse:
    """Retrieve a single enquiry by UUID."""
    enquiry = get_enquiry_or_404(db, enquiry_id)
    return serialize_enquiry(enquiry)


@router.patch("/{enquiry_id}", response_model=EnquiryResponse)
def update_enquiry_endpoint(
    enquiry_id: UUID,
    payload: EnquiryUpdate,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> EnquiryResponse:
    """Partially update an enquiry while enforcing status transition rules."""
    enquiry = update_enquiry(db, enquiry_id, payload)
    return serialize_enquiry(enquiry)


@router.post(
    "/{enquiry_id}/convert",
    response_model=LearnerResponse,
    status_code=status.HTTP_201_CREATED,
)
def convert_enquiry_endpoint(
    enquiry_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
) -> LearnerResponse:
    """Atomically convert an enquiry into an ACTIVE learner."""
    learner = convert_enquiry_to_learner(db, enquiry_id)
    return LearnerResponse.model_validate(learner)

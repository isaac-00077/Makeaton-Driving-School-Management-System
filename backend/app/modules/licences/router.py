from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Body, Depends, Query, status
from sqlalchemy.orm import Session

from backend.app.core.constants import VehicleType
from backend.app.core.dependencies import require_admin
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.licences import service
from backend.app.modules.licences.models import LicenceApplicationStatus
from backend.app.modules.licences.schemas import (
    DrivingTestCreate,
    DrivingTestReschedule,
    DrivingTestResponse,
    DrivingTestResultRequest,
    EligibilityResponse,
    GovernmentFeeCreate,
    GovernmentFeeResponse,
    LearnerLicenceUpsert,
    LicenceApplicationCreate,
    LicenceApplicationResponse,
    LicenceApplicationUpdate,
    LicenceHistoryResponse,
    PermanentLicenceCreate,
)

router = APIRouter(tags=["Licence & RTO Management"])
DB = Annotated[Session, Depends(get_db)]
Admin = Annotated[User, Depends(require_admin)]


@router.get("/licence-applications", response_model=list[LicenceApplicationResponse])
def get_applications(
    db: DB,
    _: Admin,
    search: str | None = Query(default=None, max_length=100),
    status_filter: LicenceApplicationStatus | None = Query(default=None, alias="status"),
    licence_category: VehicleType | None = Query(default=None),
    learner_id: UUID | None = Query(default=None),
) -> list[LicenceApplicationResponse]:
    return service.list_applications(
        db,
        search=search,
        status=status_filter,
        licence_category=licence_category,
        learner_id=learner_id,
    )


@router.post("/licence-applications", response_model=LicenceApplicationResponse, status_code=status.HTTP_201_CREATED)
def create_application(
    payload: LicenceApplicationCreate, db: DB, admin: Admin
) -> LicenceApplicationResponse:
    return service.create_application(db, payload, admin.id)


@router.get("/licence-applications/{application_id}", response_model=LicenceApplicationResponse)
def get_application(application_id: UUID, db: DB, _: Admin) -> LicenceApplicationResponse:
    return service.get_application(db, application_id)


@router.patch("/licence-applications/{application_id}", response_model=LicenceApplicationResponse)
def update_application(
    application_id: UUID, payload: LicenceApplicationUpdate, db: DB, admin: Admin
) -> LicenceApplicationResponse:
    return service.update_application(db, application_id, payload, admin.id)


@router.get("/licence-applications/{application_id}/eligibility", response_model=EligibilityResponse)
def get_eligibility(application_id: UUID, db: DB, _: Admin) -> EligibilityResponse:
    return service.get_eligibility(db, application_id)


@router.post("/licence-applications/{application_id}/learner-licence", response_model=LicenceApplicationResponse)
def save_learner_licence(
    application_id: UUID, payload: LearnerLicenceUpsert, db: DB, admin: Admin
) -> LicenceApplicationResponse:
    return service.upsert_learner_licence(db, application_id, payload, admin.id)


@router.get("/licence-applications/{application_id}/history", response_model=list[LicenceHistoryResponse])
def get_history(application_id: UUID, db: DB, _: Admin) -> list[LicenceHistoryResponse]:
    return service.get_application(db, application_id).history


@router.post(
    "/licence-applications/{application_id}/driving-tests",
    response_model=DrivingTestResponse,
    status_code=status.HTTP_201_CREATED,
)
def book_test(
    application_id: UUID, payload: DrivingTestCreate, db: DB, admin: Admin
) -> DrivingTestResponse:
    return service.book_driving_test(db, application_id, payload, admin.id)


@router.get(
    "/licence-applications/{application_id}/driving-tests",
    response_model=list[DrivingTestResponse],
)
def list_tests(application_id: UUID, db: DB, _: Admin) -> list[DrivingTestResponse]:
    return service.get_application(db, application_id).driving_tests


@router.patch("/driving-tests/{test_id}/reschedule", response_model=DrivingTestResponse)
def reschedule_test(
    test_id: UUID, payload: DrivingTestReschedule, db: DB, _: Admin
) -> DrivingTestResponse:
    return service.reschedule_driving_test(db, test_id, payload)


@router.post("/driving-tests/{test_id}/cancel", response_model=DrivingTestResponse)
def cancel_test(
    test_id: UUID,
    db: DB,
    admin: Admin,
    reason: str | None = Body(default=None, embed=True),
) -> DrivingTestResponse:
    return service.cancel_driving_test(db, test_id, admin.id, reason)


@router.post("/driving-tests/{test_id}/result", response_model=DrivingTestResponse)
def submit_result(
    test_id: UUID, payload: DrivingTestResultRequest, db: DB, admin: Admin
) -> DrivingTestResponse:
    return service.record_driving_test_result(db, test_id, payload, admin.id)


@router.post("/licence-applications/{application_id}/permanent-licence", response_model=LicenceApplicationResponse)
def save_permanent_licence(
    application_id: UUID, payload: PermanentLicenceCreate, db: DB, admin: Admin
) -> LicenceApplicationResponse:
    return service.record_permanent_licence(db, application_id, payload, admin.id)


@router.post(
    "/licence-applications/{application_id}/government-fees",
    response_model=GovernmentFeeResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_fee(
    application_id: UUID, payload: GovernmentFeeCreate, db: DB, admin: Admin
) -> GovernmentFeeResponse:
    return GovernmentFeeResponse.model_validate(service.add_government_fee(db, application_id, payload, admin.id))


@router.get(
    "/licence-applications/{application_id}/government-fees",
    response_model=list[GovernmentFeeResponse],
)
def list_fees(application_id: UUID, db: DB, _: Admin) -> list[GovernmentFeeResponse]:
    return [GovernmentFeeResponse.model_validate(f) for f in service.list_government_fees(db, application_id)]

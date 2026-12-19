from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.dependencies import require_admin
from backend.app.core.exceptions import register_exception_handlers
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.auth.router import router as auth_router
from backend.app.modules.enquiries.models import Enquiry, EnquiryStatus
from backend.app.modules.enquiries.router import router as enquiries_router
from backend.app.modules.learners.models import Learner, LearnerStatus
from backend.app.modules.learners.router import router as learners_router


class DashboardSummaryResponse(BaseModel):
    """Real database-backed summary metrics for the admin dashboard."""

    total_enquiries: int = Field(ge=0)
    new_enquiries: int = Field(ge=0)
    contacted_enquiries: int = Field(ge=0)
    trial_booked_enquiries: int = Field(ge=0)
    converted_enquiries: int = Field(ge=0)
    lost_enquiries: int = Field(ge=0)
    total_learners: int = Field(ge=0)
    active_learners: int = Field(ge=0)
    inactive_learners: int = Field(ge=0)
    conversion_rate: float = Field(ge=0.0, le=100.0)


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Modular backend API for FirstGear Driving School Management System (Pune). "
            "Phase 1 includes Administrator Authentication, Enquiry Management, and Learner Management."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)

    @app.get("/", tags=["System"])
    def root() -> dict[str, str]:
        """Basic application metadata."""
        return {
            "application": settings.app_name,
            "version": settings.app_version,
            "status": "running",
            "docs": "/docs",
        }

    @app.get("/health", tags=["System"])
    def health_check() -> dict[str, str]:
        """Application liveness check."""
        return {"status": "ok"}

    @app.get("/health/db", tags=["System"])
    def database_health_check(db: Annotated[Session, Depends(get_db)]) -> dict[str, str]:
        """Lightweight PostgreSQL connectivity check."""
        try:
            db.execute(text("SELECT 1"))
        except SQLAlchemyError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Database is unavailable.",
            ) from exc
        return {"status": "ok", "database": "connected"}

    # Module routers under /api/v1
    app.include_router(auth_router, prefix=settings.api_v1_prefix)
    app.include_router(enquiries_router, prefix=settings.api_v1_prefix)
    app.include_router(learners_router, prefix=settings.api_v1_prefix)

    # Future developer integration:
    # from backend.app.modules.instructors.router import router as instructors_router
    # from backend.app.modules.vehicles.router import router as vehicles_router
    # app.include_router(instructors_router, prefix=settings.api_v1_prefix)
    # app.include_router(vehicles_router, prefix=settings.api_v1_prefix)

    @app.get(
        f"{settings.api_v1_prefix}/dashboard/summary",
        response_model=DashboardSummaryResponse,
        tags=["Dashboard"],
    )
    def get_dashboard_summary(
        db: Annotated[Session, Depends(get_db)],
        _: Annotated[User, Depends(require_admin)],
    ) -> DashboardSummaryResponse:
        """Return live database counts for enquiries, learners, and conversion rate."""
        enquiry_rows = db.execute(
            select(Enquiry.status, func.count(Enquiry.id)).group_by(Enquiry.status)
        ).all()
        enquiry_counts: dict[str, int] = {row[0]: int(row[1]) for row in enquiry_rows}

        learner_rows = db.execute(
            select(Learner.status, func.count(Learner.id)).group_by(Learner.status)
        ).all()
        learner_counts: dict[str, int] = {row[0]: int(row[1]) for row in learner_rows}

        total_enquiries = sum(enquiry_counts.values())
        converted_enquiries = enquiry_counts.get(EnquiryStatus.CONVERTED.value, 0)
        conversion_rate = (
            round((converted_enquiries / total_enquiries) * 100, 2)
            if total_enquiries > 0
            else 0.0
        )

        return DashboardSummaryResponse(
            total_enquiries=total_enquiries,
            new_enquiries=enquiry_counts.get(EnquiryStatus.NEW.value, 0),
            contacted_enquiries=enquiry_counts.get(EnquiryStatus.CONTACTED.value, 0),
            trial_booked_enquiries=enquiry_counts.get(EnquiryStatus.TRIAL_BOOKED.value, 0),
            converted_enquiries=converted_enquiries,
            lost_enquiries=enquiry_counts.get(EnquiryStatus.LOST.value, 0),
            total_learners=sum(learner_counts.values()),
            active_learners=learner_counts.get(LearnerStatus.ACTIVE.value, 0),
            inactive_learners=learner_counts.get(LearnerStatus.INACTIVE.value, 0),
            conversion_rate=conversion_rate,
        )

    return app


app = create_app()

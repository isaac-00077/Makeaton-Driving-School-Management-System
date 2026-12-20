from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.constants import VehicleType
from backend.app.core.dependencies import require_admin
from backend.app.core.exceptions import register_exception_handlers
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.auth.router import router as auth_router
from backend.app.modules.courses.models import Course
from backend.app.modules.courses.router import router as courses_router
from backend.app.modules.enquiries.models import Enquiry, EnquiryStatus
from backend.app.modules.enquiries.router import router as enquiries_router
from backend.app.modules.enrollments.models import Enrollment, EnrollmentStatus
from backend.app.modules.enrollments.router import router as enrollments_router
from backend.app.modules.instructors.models import Instructor, InstructorStatus
from backend.app.modules.instructors.router import router as instructors_router
from backend.app.modules.learners.models import Learner, LearnerStatus
from backend.app.modules.learners.router import router as learners_router
from backend.app.modules.vehicles.models import Vehicle, VehicleStatus
from backend.app.modules.vehicles.router import router as vehicles_router
from backend.app.modules.scheduling.router import router as scheduling_router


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
    total_instructors: int = Field(ge=0)
    available_instructors: int = Field(ge=0)
    on_leave_instructors: int = Field(ge=0)
    inactive_instructors: int = Field(ge=0)
    total_vehicles: int = Field(ge=0)
    available_vehicles: int = Field(ge=0)
    maintenance_vehicles: int = Field(ge=0)
    breakdown_vehicles: int = Field(ge=0)
    inactive_vehicles: int = Field(ge=0)
    car_count: int = Field(ge=0)
    scooter_count: int = Field(ge=0)
    active_courses: int = Field(ge=0)
    total_enrollments: int = Field(ge=0)
    active_enrollments: int = Field(ge=0)
    completed_enrollments: int = Field(ge=0)


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Modular backend API for FirstGear Driving School Management System (Pune). "
            "Includes Administrator Authentication, Enquiry Management, Learner Management, "
            "Instructor Management, Vehicle Management, Course Management, Enrollment Management, "
            "and Lesson Scheduling."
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
    app.include_router(instructors_router, prefix=settings.api_v1_prefix)
    app.include_router(vehicles_router, prefix=settings.api_v1_prefix)
    app.include_router(courses_router, prefix=settings.api_v1_prefix)
    app.include_router(enrollments_router, prefix=settings.api_v1_prefix)
    app.include_router(scheduling_router, prefix=settings.api_v1_prefix)

    @app.get(
        f"{settings.api_v1_prefix}/dashboard/summary",
        response_model=DashboardSummaryResponse,
        tags=["Dashboard"],
    )
    def get_dashboard_summary(
        db: Annotated[Session, Depends(get_db)],
        _: Annotated[User, Depends(require_admin)],
    ) -> DashboardSummaryResponse:
        """Return live database counts for enquiries, learners, instructors, and vehicles."""
        enquiry_counts = {
            row[0]: int(row[1])
            for row in db.execute(
                select(Enquiry.status, func.count(Enquiry.id)).group_by(Enquiry.status)
            ).all()
        }
        learner_counts = {
            row[0]: int(row[1])
            for row in db.execute(
                select(Learner.status, func.count(Learner.id)).group_by(Learner.status)
            ).all()
        }
        instructor_counts = {
            row[0]: int(row[1])
            for row in db.execute(
                select(Instructor.status, func.count(Instructor.id)).group_by(Instructor.status)
            ).all()
        }
        vehicle_status_counts = {
            row[0]: int(row[1])
            for row in db.execute(
                select(Vehicle.status, func.count(Vehicle.id)).group_by(Vehicle.status)
            ).all()
        }
        vehicle_type_counts = {
            row[0]: int(row[1])
            for row in db.execute(
                select(Vehicle.vehicle_type, func.count(Vehicle.id)).group_by(Vehicle.vehicle_type)
            ).all()
        }
        active_courses = int(
            db.scalar(select(func.count(Course.id)).where(Course.is_active == True)) or 0
        )
        enrollment_counts = {
            row[0]: int(row[1])
            for row in db.execute(
                select(Enrollment.status, func.count(Enrollment.id)).group_by(Enrollment.status)
            ).all()
        }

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
            total_instructors=sum(instructor_counts.values()),
            available_instructors=instructor_counts.get(InstructorStatus.AVAILABLE.value, 0),
            on_leave_instructors=instructor_counts.get(InstructorStatus.ON_LEAVE.value, 0),
            inactive_instructors=instructor_counts.get(InstructorStatus.INACTIVE.value, 0),
            total_vehicles=sum(vehicle_status_counts.values()),
            available_vehicles=vehicle_status_counts.get(VehicleStatus.AVAILABLE.value, 0),
            maintenance_vehicles=vehicle_status_counts.get(VehicleStatus.MAINTENANCE.value, 0),
            breakdown_vehicles=vehicle_status_counts.get(VehicleStatus.BREAKDOWN.value, 0),
            inactive_vehicles=vehicle_status_counts.get(VehicleStatus.INACTIVE.value, 0),
            car_count=vehicle_type_counts.get(VehicleType.CAR.value, 0),
            scooter_count=vehicle_type_counts.get(VehicleType.SCOOTER.value, 0),
            active_courses=active_courses,
            total_enrollments=sum(enrollment_counts.values()),
            active_enrollments=enrollment_counts.get(EnrollmentStatus.ACTIVE.value, 0),
            completed_enrollments=enrollment_counts.get(EnrollmentStatus.COMPLETED.value, 0),
        )

    return app


app = create_app()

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
from backend.app.modules.analytics.router import router as analytics_router
from backend.app.modules.auth.models import User
from backend.app.modules.auth.router import router as auth_router
from backend.app.modules.courses.models import Course
from backend.app.modules.courses.router import router as courses_router
from backend.app.modules.documents.models import DocumentVerificationStatus, LearnerDocument
from backend.app.modules.documents.router import router as documents_router
from backend.app.modules.enquiries.models import Enquiry, EnquiryStatus
from backend.app.modules.enquiries.router import router as enquiries_router
from backend.app.modules.enrollments.models import Enrollment, EnrollmentStatus
from backend.app.modules.enrollments.router import router as enrollments_router
from backend.app.modules.fleet.router import router as fleet_router
from backend.app.modules.instructors.models import Instructor, InstructorStatus
from backend.app.modules.instructors.router import router as instructors_router
from backend.app.modules.learners.models import Learner, LearnerStatus
from backend.app.modules.learners.router import router as learners_router
from backend.app.modules.licences.models import DrivingTestAttempt, DrivingTestStatus, LearnerLicence
from backend.app.modules.licences.router import router as licences_router
from backend.app.modules.notifications.router import router as notifications_router
from backend.app.modules.payments.router import router as payments_router
from backend.app.modules.payroll.router import router as payroll_router
from backend.app.modules.portals.router import router as portals_router
from backend.app.modules.progress.models import LearnerReadiness, ReadinessStatus
from backend.app.modules.progress.router import router as progress_router
from backend.app.modules.scheduling.models import Lesson
from backend.app.modules.scheduling.router import router as scheduling_router
from backend.app.modules.theory.models import MockTestAttempt
from backend.app.modules.theory.router import router as theory_router
from backend.app.modules.vehicles.models import Vehicle, VehicleStatus
from backend.app.modules.vehicles.router import router as vehicles_router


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
    # Round 3 live metrics
    completed_practical_lessons: int = Field(ge=0)
    learners_needing_practice: int = Field(ge=0)
    learners_assessed_ready: int = Field(ge=0)
    pending_document_verifications: int = Field(ge=0)
    upcoming_ll_expirations: int = Field(ge=0)
    upcoming_rto_tests: int = Field(ge=0)
    driving_tests_passed: int = Field(ge=0)
    driving_tests_failed: int = Field(ge=0)
    theory_test_attempts: int = Field(ge=0)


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

    @app.get(f"{settings.api_v1_prefix}/public/courses", tags=["Public"])
    def public_courses(db: Annotated[Session, Depends(get_db)]) -> list[dict]:
        """Return active public course catalog details (no private records exposed)."""
        rows = db.scalars(
            select(Course).where(Course.is_active == True).order_by(Course.vehicle_type, Course.price)
        ).all()
        return [
            {
                "code": c.code,
                "name": c.name,
                "description": c.description,
                "vehicle_type": c.vehicle_type,
                "pricing_type": c.pricing_type,
                "price": float(c.price),
                "total_lessons": c.total_lessons,
                "duration_minutes": c.duration_minutes,
                "includes_pickup": c.includes_pickup,
                "includes_theory": c.includes_theory,
                "simulator_sessions": c.simulator_sessions,
                "includes_licence_service": c.includes_licence_service,
                "includes_rto_booking": c.includes_rto_booking,
                "includes_test_vehicle": c.includes_test_vehicle,
            }
            for c in rows
        ]

    # Module routers under /api/v1
    app.include_router(auth_router, prefix=settings.api_v1_prefix)
    app.include_router(enquiries_router, prefix=settings.api_v1_prefix)
    app.include_router(learners_router, prefix=settings.api_v1_prefix)
    app.include_router(instructors_router, prefix=settings.api_v1_prefix)
    app.include_router(vehicles_router, prefix=settings.api_v1_prefix)
    app.include_router(courses_router, prefix=settings.api_v1_prefix)
    app.include_router(enrollments_router, prefix=settings.api_v1_prefix)
    app.include_router(scheduling_router, prefix=settings.api_v1_prefix)
    app.include_router(progress_router, prefix=settings.api_v1_prefix)
    app.include_router(documents_router, prefix=settings.api_v1_prefix)
    app.include_router(theory_router, prefix=settings.api_v1_prefix)
    app.include_router(licences_router, prefix=settings.api_v1_prefix)
    app.include_router(payments_router, prefix=settings.api_v1_prefix)
    app.include_router(fleet_router, prefix=settings.api_v1_prefix)
    app.include_router(payroll_router, prefix=settings.api_v1_prefix)
    app.include_router(notifications_router, prefix=settings.api_v1_prefix)
    app.include_router(portals_router, prefix=settings.api_v1_prefix)
    app.include_router(analytics_router, prefix=settings.api_v1_prefix)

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
        from datetime import date as dt_date, timedelta as dt_timedelta
        from backend.app.database import utc_now as _utc_now

        completed_practical_lessons = int(
            db.scalar(select(func.count(Lesson.id)).where(Lesson.status == "COMPLETED")) or 0
        )
        # Latest readiness status per enrollment
        latest_readiness_sub = (
            select(
                LearnerReadiness.enrollment_id,
                LearnerReadiness.readiness_status,
                func.row_number()
                .over(partition_by=LearnerReadiness.enrollment_id, order_by=LearnerReadiness.assessed_at.desc())
                .label("rn"),
            )
            .subquery()
        )
        readiness_rows = db.execute(
            select(latest_readiness_sub.c.readiness_status, func.count())
            .where(latest_readiness_sub.c.rn == 1)
            .group_by(latest_readiness_sub.c.readiness_status)
        ).all()
        readiness_counts = {r[0]: int(r[1]) for r in readiness_rows}

        pending_document_verifications = int(
            db.scalar(
                select(func.count(LearnerDocument.id)).where(
                    LearnerDocument.is_current == True,
                    LearnerDocument.verification_status == DocumentVerificationStatus.PENDING.value,
                )
            )
            or 0
        )
        today = dt_date.today()
        upcoming_ll_expirations = int(
            db.scalar(
                select(func.count(LearnerLicence.id)).where(
                    LearnerLicence.expiry_date >= today,
                    LearnerLicence.expiry_date <= today + dt_timedelta(days=30),
                )
            )
            or 0
        )
        now_utc = _utc_now()
        upcoming_rto_tests = int(
            db.scalar(
                select(func.count(DrivingTestAttempt.id)).where(
                    DrivingTestAttempt.status == DrivingTestStatus.SCHEDULED.value,
                    DrivingTestAttempt.appointment_time >= now_utc,
                )
            )
            or 0
        )
        test_result_rows = db.execute(
            select(DrivingTestAttempt.status, func.count(DrivingTestAttempt.id)).group_by(
                DrivingTestAttempt.status
            )
        ).all()
        test_result_counts = {r[0]: int(r[1]) for r in test_result_rows}
        theory_test_attempts = int(db.scalar(select(func.count(MockTestAttempt.id))) or 0)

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
            completed_practical_lessons=completed_practical_lessons,
            learners_needing_practice=readiness_counts.get(ReadinessStatus.NEEDS_PRACTICE.value, 0),
            learners_assessed_ready=readiness_counts.get(ReadinessStatus.READY.value, 0),
            pending_document_verifications=pending_document_verifications,
            upcoming_ll_expirations=upcoming_ll_expirations,
            upcoming_rto_tests=upcoming_rto_tests,
            driving_tests_passed=test_result_counts.get(DrivingTestStatus.PASSED.value, 0),
            driving_tests_failed=test_result_counts.get(DrivingTestStatus.FAILED.value, 0),
            theory_test_attempts=theory_test_attempts,
        )

    return app


app = create_app()

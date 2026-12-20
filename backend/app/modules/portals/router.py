"""Role-scoped self-service portal endpoints for LEARNER, INSTRUCTOR, and PARENT."""
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.dependencies import (
    get_linked_learner_ids,
    require_instructor,
    require_learner,
    require_parent,
)
from backend.app.core.exceptions import ForbiddenError, NotFoundError
from backend.app.database import get_db, utc_now
from backend.app.modules.auth.models import User
from backend.app.modules.courses.models import Course
from backend.app.modules.enrollments.models import Enrollment
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.learners.models import Learner
from backend.app.modules.licences.models import LicenceApplication
from backend.app.modules.payments import service as pay_service
from backend.app.modules.payroll.models import InstructorPayroll
from backend.app.modules.progress import service as prog_service
from backend.app.modules.progress.schemas import AssessmentCreate, ReadinessCreate
from backend.app.modules.scheduling import service as sched_service
from backend.app.modules.scheduling.models import Lesson
from backend.app.modules.scheduling.schemas import Booking, Cancel, Completion, Notes
from backend.app.modules.theory import service as theory_service
from backend.app.modules.theory.schemas import AttemptAnswersUpdate, AttemptStartRequest
from backend.app.modules.vehicles.models import Vehicle

router = APIRouter(prefix="/portal", tags=["Role Portals"])
DB = Annotated[Session, Depends(get_db)]
LearnerUser = Annotated[User, Depends(require_learner)]
InstructorUser = Annotated[User, Depends(require_instructor)]
ParentUser = Annotated[User, Depends(require_parent)]


def _learner_snapshot(db: Session, learner_id: UUID, actor: User, *, include_docs_link: bool = True) -> dict:
    learner = db.get(Learner, learner_id)
    if learner is None:
        raise NotFoundError("Learner not found.")
    enrollments = list(
        db.scalars(
            select(Enrollment).where(Enrollment.learner_id == learner_id).order_by(Enrollment.created_at.desc())
        ).all()
    )
    enr_data = []
    for e in enrollments:
        course = db.get(Course, e.course_id)
        billing = pay_service.get_enrollment_billing_summary(db, e.id, actor)
        completed_count = len(
            db.scalars(select(Lesson.id).where(Lesson.enrollment_id == e.id, Lesson.status == "COMPLETED")).all()
        )
        progress = prog_service.get_enrollment_progress(db, e.id)
        lic_app = db.scalar(
            select(LicenceApplication).where(LicenceApplication.enrollment_id == e.id).limit(1)
        )
        theory_done = len(theory_service.list_learner_attempts(db, learner_id))
        paid_any = float(billing.net_paid) > 0
        readiness_val = progress.latest_readiness.readiness_status.value if progress.latest_readiness else "NOT_ASSESSED"
        lic_status = lic_app.status if lic_app else None
        is_refresher = course is not None and course.pricing_type == "PER_LESSON"

        if is_refresher:
            milestones = [
                {"key": "ENROLLED", "label": "Enrollment", "done": True},
                {"key": "PAID", "label": "Payment", "done": paid_any},
                {"key": "PRACTICE", "label": "Refresher Sessions", "done": completed_count >= 1},
                {"key": "READINESS", "label": "Confidence Review", "done": readiness_val in ("ALMOST_READY", "READY")},
            ]
        else:
            milestones = [
                {"key": "ENROLLED", "label": "Enrollment", "done": True},
                {"key": "INITIAL_PAYMENT", "label": "Initial Payment", "done": paid_any},
                {"key": "THEORY", "label": "Theory Prep", "done": theory_done > 0 or progress.theory_sessions_completed > 0},
                {"key": "FIRST_LESSON", "label": "First Lesson", "done": completed_count >= 1},
                {"key": "BASIC_CONTROL", "label": "Basic Control", "done": completed_count >= 3},
                {"key": "ROAD_PRACTICE", "label": "Road Practice", "done": completed_count >= 8},
                {"key": "ADVANCED", "label": "Advanced Skills", "done": completed_count >= 14 or (e.total_lessons <= 10 and completed_count >= 7)},
                {"key": "READINESS", "label": "Driving Readiness", "done": readiness_val == "READY"},
                {"key": "RTO_TEST", "label": "RTO Test", "done": lic_status in ("TEST_PASSED", "DL_APPLICATION_SUBMITTED", "DL_ISSUED", "CLOSED")},
                {"key": "LICENCE", "label": "Licence Complete", "done": lic_status in ("DL_ISSUED", "CLOSED")},
            ]

        enr_data.append(
            {
                "id": str(e.id),
                "course_id": str(e.course_id),
                "course_name": course.name if course else e.vehicle_type,
                "pricing_type": course.pricing_type if course else "PACKAGE",
                "vehicle_type": e.vehicle_type,
                "duration_minutes": e.duration_minutes,
                "status": e.status,
                "total_lessons": e.total_lessons,
                "remaining_lessons": e.remaining_lessons,
                "reserved_lessons": e.reserved_lessons,
                "available_lessons": e.remaining_lessons - e.reserved_lessons,
                "completed_practical_lessons": completed_count,
                "latest_readiness": readiness_val,
                "milestones": milestones,
                "billing": billing.model_dump(mode="json"),
            }
        )

    lessons = list(
        db.scalars(
            select(Lesson).where(Lesson.learner_id == learner_id).order_by(Lesson.start_time.desc()).limit(30)
        ).all()
    )
    lesson_rows = [
        {
            "id": str(l.id),
            "enrollment_id": str(l.enrollment_id),
            "start_time": l.start_time.isoformat(),
            "end_time": l.end_time.isoformat(),
            "status": l.status,
            "attendance_status": l.attendance_status,
            "instructor_name": (db.get(Instructor, l.instructor_id).full_name if db.get(Instructor, l.instructor_id) else None),
            "vehicle_label": (
                f"{db.get(Vehicle, l.vehicle_id).name} ({db.get(Vehicle, l.vehicle_id).registration_number})"
                if db.get(Vehicle, l.vehicle_id)
                else None
            ),
        }
        for l in lessons
    ]

    lic_apps = [
        {"id": str(a.id), "licence_category": a.licence_category, "status": a.status, "service_mode": a.service_mode}
        for a in db.scalars(select(LicenceApplication).where(LicenceApplication.learner_id == learner_id)).all()
    ]
    theory_attempts = [t.model_dump(mode="json") for t in theory_service.list_learner_attempts(db, learner_id)]
    assigned_inst = db.get(Instructor, learner.assigned_instructor_id) if learner.assigned_instructor_id else None
    assigned_veh = db.get(Vehicle, learner.assigned_vehicle_id) if learner.assigned_vehicle_id else None

    return {
        "learner": {
            "id": str(learner.id),
            "full_name": learner.full_name,
            "preferred_vehicle": learner.preferred_vehicle,
            "pickup_address": learner.pickup_address if include_docs_link else None,
            "assigned_instructor": assigned_inst.full_name if assigned_inst else None,
            "assigned_vehicle": f"{assigned_veh.name} ({assigned_veh.registration_number})" if assigned_veh else None,
        },
        "enrollments": enr_data,
        "lessons": lesson_rows,
        "licence_applications": lic_apps,
        "theory_attempts": theory_attempts,
    }


@router.get("/learner/dashboard")
def learner_dashboard(db: DB, user: LearnerUser) -> dict:
    return _learner_snapshot(db, user.learner_id, user, include_docs_link=True)


@router.get("/learner/availability")
def learner_availability(
    db: DB,
    user: LearnerUser,
    enrollment_id: UUID = Query(...),
    target_date: str = Query(..., alias="date"),
) -> list[dict]:
    from datetime import date as dt_date
    enr = db.get(Enrollment, enrollment_id)
    if enr is None or enr.learner_id != user.learner_id:
        raise ForbiddenError("Not authorized for this enrollment.")
    parsed = dt_date.fromisoformat(target_date)
    return sched_service.availability(db, parsed, enrollment_id)


@router.post("/learner/lessons", status_code=status.HTTP_201_CREATED)
def learner_book_lesson(payload: Booking, db: DB, user: LearnerUser):
    enr = db.get(Enrollment, payload.enrollment_id)
    if enr is None or enr.learner_id != user.learner_id:
        raise ForbiddenError("You can only book lessons for your own enrollment.")
    return sched_service.book(db, payload)


@router.post("/learner/lessons/{lesson_id}/cancel")
def learner_cancel_lesson(lesson_id: UUID, payload: Cancel, db: DB, user: LearnerUser):
    lesson = db.get(Lesson, lesson_id)
    if lesson is None or lesson.learner_id != user.learner_id:
        raise ForbiddenError("You can only cancel your own lessons.")
    payload.origin = "LEARNER"
    return sched_service.cancel(db, lesson_id, payload)


@router.get("/learner/theory/tests")
def learner_theory_tests(db: DB, _: LearnerUser):
    return [t for t in theory_service.list_mock_tests(db) if t.is_active]


@router.post("/learner/theory/attempts/start", status_code=status.HTTP_201_CREATED)
def learner_start_theory(payload: AttemptStartRequest, db: DB, user: LearnerUser):
    if payload.learner_id is not None and payload.learner_id != user.learner_id:
        raise ForbiddenError("You can only start a mock test for your own learner account.")
    payload.learner_id = user.learner_id
    return theory_service.start_attempt(db, payload, user.id)


@router.put("/learner/theory/attempts/{attempt_id}/answers")
def learner_save_theory(attempt_id: UUID, payload: AttemptAnswersUpdate, db: DB, user: LearnerUser):
    from backend.app.modules.theory.models import MockTestAttempt
    att = db.get(MockTestAttempt, attempt_id)
    if att is None or att.learner_id != user.learner_id:
        raise ForbiddenError("Not authorized for this attempt.")
    return theory_service.save_answers(db, attempt_id, payload)


@router.get("/learner/theory/attempts/{attempt_id}")
def learner_get_theory_attempt(attempt_id: UUID, db: DB, user: LearnerUser):
    from backend.app.modules.theory.models import MockTestAttempt
    att = db.get(MockTestAttempt, attempt_id)
    if att is None or att.learner_id != user.learner_id:
        raise ForbiddenError("Not authorized for this attempt.")
    return theory_service.get_attempt_active(db, attempt_id)


@router.get("/learner/theory/attempts/{attempt_id}/results")
def learner_get_theory_results(attempt_id: UUID, db: DB, user: LearnerUser):
    from backend.app.modules.theory.models import MockTestAttempt
    att = db.get(MockTestAttempt, attempt_id)
    if att is None or att.learner_id != user.learner_id:
        raise ForbiddenError("Not authorized for this attempt.")
    return theory_service.get_attempt_results(db, attempt_id)


@router.post("/learner/theory/attempts/{attempt_id}/submit")
def learner_submit_theory(attempt_id: UUID, db: DB, user: LearnerUser):
    from backend.app.modules.theory.models import MockTestAttempt
    att = db.get(MockTestAttempt, attempt_id)
    if att is None or att.learner_id != user.learner_id:
        raise ForbiddenError("Not authorized for this attempt.")
    return theory_service.submit_attempt(db, attempt_id)


@router.get("/instructor/dashboard")
def instructor_dashboard(db: DB, user: InstructorUser) -> dict:
    inst = db.get(Instructor, user.instructor_id)
    if inst is None:
        raise NotFoundError("Instructor profile not found.")
    lessons = list(
        db.scalars(
            select(Lesson)
            .where(Lesson.instructor_id == inst.id)
            .order_by(Lesson.start_time.desc())
            .limit(50)
        ).all()
    )
    completed = [l for l in lessons if l.status == "COMPLETED"]
    total_mins = sum(
        (l.actual_duration_minutes or int((l.end_time - l.start_time).total_seconds() // 60)) for l in completed
    )
    hours = round(total_mins / 60.0, 2)
    payrolls = list(
        db.scalars(
            select(InstructorPayroll)
            .where(InstructorPayroll.instructor_id == inst.id)
            .order_by(InstructorPayroll.period_end.desc())
        ).all()
    )
    return {
        "instructor": {
            "id": str(inst.id),
            "full_name": inst.full_name,
            "vehicle_qualification": inst.vehicle_qualification,
            "hourly_rate": float(inst.hourly_rate),
            "status": inst.status,
        },
        "stats": {
            "assigned_lessons": len(lessons),
            "completed_lessons": len(completed),
            "teaching_hours": hours,
            "estimated_earnings": round(hours * float(inst.hourly_rate), 2),
        },
        "lessons": [
            {
                "id": str(l.id),
                "enrollment_id": str(l.enrollment_id),
                "learner_name": (db.get(Learner, l.learner_id).full_name if db.get(Learner, l.learner_id) else None),
                "pickup_address": l.pickup_address,
                "vehicle_id": str(l.vehicle_id),
                "vehicle_label": (
                    f"{db.get(Vehicle, l.vehicle_id).name} ({db.get(Vehicle, l.vehicle_id).registration_number})"
                    if db.get(Vehicle, l.vehicle_id)
                    else None
                ),
                "start_time": l.start_time.isoformat(),
                "end_time": l.end_time.isoformat(),
                "status": l.status,
                "attendance_status": l.attendance_status,
            }
            for l in lessons
        ],
        "payrolls": [
            {
                "id": str(p.id),
                "period_start": str(p.period_start),
                "period_end": str(p.period_end),
                "total_hours": float(p.total_hours),
                "final_payable": float(p.final_payable),
                "status": p.status,
            }
            for p in payrolls
        ],
    }


def _assert_own_lesson(db: Session, lesson_id: UUID, instructor_id: UUID) -> Lesson:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise NotFoundError("Lesson not found.")
    if lesson.instructor_id != instructor_id:
        raise ForbiddenError("You can only perform actions on your assigned lessons.")
    return lesson


@router.post("/instructor/lessons/{lesson_id}/start")
def instructor_start_lesson(lesson_id: UUID, payload: Notes, db: DB, user: InstructorUser):
    _assert_own_lesson(db, lesson_id, user.instructor_id)
    return sched_service.transition(db, lesson_id, "start", payload)


@router.post("/instructor/lessons/{lesson_id}/complete")
def instructor_complete_lesson(lesson_id: UUID, payload: Completion, db: DB, user: InstructorUser):
    _assert_own_lesson(db, lesson_id, user.instructor_id)
    return sched_service.transition(db, lesson_id, "complete", payload)


@router.post("/instructor/lessons/{lesson_id}/no-show")
def instructor_no_show_lesson(lesson_id: UUID, payload: Notes, db: DB, user: InstructorUser):
    _assert_own_lesson(db, lesson_id, user.instructor_id)
    return sched_service.transition(db, lesson_id, "no-show", payload)


@router.post("/instructor/lessons/{lesson_id}/assessment", status_code=status.HTTP_201_CREATED)
def instructor_assess_lesson(lesson_id: UUID, payload: AssessmentCreate, db: DB, user: InstructorUser):
    _assert_own_lesson(db, lesson_id, user.instructor_id)
    return prog_service.create_lesson_assessment(db, lesson_id, payload, user.id)


@router.post("/instructor/enrollments/{enrollment_id}/readiness", status_code=status.HTTP_201_CREATED)
def instructor_record_readiness(enrollment_id: UUID, payload: ReadinessCreate, db: DB, user: InstructorUser):
    payload.assessed_by_instructor_id = user.instructor_id
    return prog_service.record_readiness(db, enrollment_id, payload, user.id)


@router.get("/parent/dashboard")
def parent_dashboard(db: DB, user: ParentUser) -> dict:
    """Read-only parent view — NEVER exposes identity documents, signatures, or raw personal IDs."""
    learner_ids = get_linked_learner_ids(db, user)
    if not learner_ids:
        return {"linked_learners": []}
    return {
        "linked_learners": [
            _learner_snapshot(db, lid, user, include_docs_link=False) for lid in sorted(learner_ids, key=str)
        ]
    }

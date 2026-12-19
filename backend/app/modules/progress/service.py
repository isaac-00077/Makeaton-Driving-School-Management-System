from datetime import date
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.core.constants import VehicleType
from backend.app.core.exceptions import ConflictError, NotFoundError
from backend.app.modules.courses.models import Course
from backend.app.modules.enrollments.models import Enrollment
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.learners.models import Learner
from backend.app.modules.progress.models import (
    LearnerReadiness,
    LessonAssessment,
    LessonSkillRating,
    ReadinessStatus,
    Skill,
    TrainingCompletionStatus,
    TrainingSession,
    TrainingSessionType,
)
from backend.app.modules.progress.schemas import (
    AssessmentCreate,
    AssessmentResponse,
    AssessmentUpdate,
    EnrollmentProgressResponse,
    LatestSkillProgress,
    ReadinessCreate,
    ReadinessResponse,
    SkillRatingInput,
    SkillRatingResponse,
    TrainingSessionCreate,
    TrainingSessionUpdate,
    TrainingSessionResponse,
)
from backend.app.modules.scheduling.models import Lesson


def list_skills(db: Session, vehicle_type: VehicleType | None = None, include_inactive: bool = False) -> list[Skill]:
    stmt = select(Skill).order_by(Skill.vehicle_type.asc(), Skill.sort_order.asc(), Skill.name.asc())
    if vehicle_type is not None:
        stmt = stmt.where(Skill.vehicle_type == vehicle_type.value)
    if not include_inactive:
        stmt = stmt.where(Skill.is_active == True)
    return list(db.scalars(stmt).all())


def _serialize_assessment(db: Session, assessment: LessonAssessment) -> AssessmentResponse:
    ins = db.get(Instructor, assessment.instructor_id)
    ratings = [
        SkillRatingResponse(
            id=sr.id,
            skill_id=sr.skill_id,
            skill_code=sr.skill.code,
            skill_name=sr.skill.name,
            rating=sr.rating,
            notes=sr.notes,
        )
        for sr in sorted(assessment.skill_ratings, key=lambda r: (r.skill.sort_order, r.skill.name))
    ]
    return AssessmentResponse(
        id=assessment.id,
        lesson_id=assessment.lesson_id,
        enrollment_id=assessment.enrollment_id,
        learner_id=assessment.learner_id,
        instructor_id=assessment.instructor_id,
        instructor_name=ins.full_name if ins else None,
        assessment_date=assessment.assessment_date,
        overall_rating=assessment.overall_rating,
        observations=assessment.observations,
        mistakes_and_improvements=assessment.mistakes_and_improvements,
        next_lesson_recommendations=assessment.next_lesson_recommendations,
        safety_concerns=assessment.safety_concerns,
        created_by_user_id=assessment.created_by_user_id,
        created_at=assessment.created_at,
        updated_at=assessment.updated_at,
        skill_ratings=ratings,
    )


def _validate_skill_ratings(
    db: Session,
    vehicle_type: str,
    skill_ratings: list[SkillRatingInput],
) -> None:
    seen: set[UUID] = set()
    for sr in skill_ratings:
        if sr.skill_id in seen:
            raise ConflictError("Duplicate skill rating provided in the same assessment.")
        seen.add(sr.skill_id)
        skill = db.get(Skill, sr.skill_id)
        if skill is None:
            raise NotFoundError(f"Skill '{sr.skill_id}' not found.")
        if skill.vehicle_type != vehicle_type:
            raise ConflictError(
                f"Skill '{skill.name}' applies to {skill.vehicle_type}, not {vehicle_type}."
            )


def _get_assessment_loaded(db: Session, lesson_id: UUID) -> LessonAssessment | None:
    return db.scalar(
        select(LessonAssessment)
        .options(selectinload(LessonAssessment.skill_ratings).selectinload(LessonSkillRating.skill))
        .where(LessonAssessment.lesson_id == lesson_id)
    )


def create_lesson_assessment(
    db: Session,
    lesson_id: UUID,
    payload: AssessmentCreate,
    created_by_user_id: UUID,
) -> AssessmentResponse:
    """Create a skill assessment for a COMPLETED practical lesson (never deducts credits)."""
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise NotFoundError("Lesson not found.")
    if lesson.status != "COMPLETED":
        raise ConflictError(
            f"Assessments can only be created for COMPLETED lessons (current status: {lesson.status})."
        )
    if db.scalar(select(LessonAssessment.id).where(LessonAssessment.lesson_id == lesson_id)) is not None:
        raise ConflictError("An assessment already exists for this lesson. Edit the existing assessment instead.")

    enrollment = db.get(Enrollment, lesson.enrollment_id)
    if enrollment is None:
        raise NotFoundError("Associated enrollment not found.")

    _validate_skill_ratings(db, enrollment.vehicle_type, payload.skill_ratings)

    assessment = LessonAssessment(
        lesson_id=lesson.id,
        enrollment_id=lesson.enrollment_id,
        learner_id=lesson.learner_id,
        instructor_id=lesson.instructor_id,
        assessment_date=payload.assessment_date or (lesson.completed_at.date() if lesson.completed_at else date.today()),
        overall_rating=payload.overall_rating,
        observations=payload.observations,
        mistakes_and_improvements=payload.mistakes_and_improvements,
        next_lesson_recommendations=payload.next_lesson_recommendations,
        safety_concerns=payload.safety_concerns,
        created_by_user_id=created_by_user_id,
    )
    db.add(assessment)
    db.flush()

    for sr in payload.skill_ratings:
        db.add(
            LessonSkillRating(
                assessment_id=assessment.id,
                skill_id=sr.skill_id,
                rating=sr.rating,
                notes=sr.notes,
            )
        )

    db.commit()
    return _serialize_assessment(db, _get_assessment_loaded(db, lesson_id))


def get_lesson_assessment(db: Session, lesson_id: UUID) -> AssessmentResponse:
    assessment = _get_assessment_loaded(db, lesson_id)
    if assessment is None:
        raise NotFoundError("Assessment not found for this lesson.")
    return _serialize_assessment(db, assessment)


def update_lesson_assessment(
    db: Session,
    lesson_id: UUID,
    payload: AssessmentUpdate,
) -> AssessmentResponse:
    """Update an existing lesson assessment without modifying lesson credits."""
    assessment = _get_assessment_loaded(db, lesson_id)
    if assessment is None:
        raise NotFoundError("Assessment not found for this lesson.")

    enrollment = db.get(Enrollment, assessment.enrollment_id)
    updates = payload.model_dump(exclude_unset=True)

    for field in ("assessment_date", "overall_rating"):
        if field in updates and updates[field] is None:
            raise ConflictError(f"Field '{field}' cannot be null.")

    if "skill_ratings" in updates and payload.skill_ratings is not None:
        _validate_skill_ratings(db, enrollment.vehicle_type, payload.skill_ratings)
        # Replace skill rating set cleanly inside same transaction
        assessment.skill_ratings.clear()
        db.flush()
        for sr in payload.skill_ratings:
            db.add(
                LessonSkillRating(
                    assessment_id=assessment.id,
                    skill_id=sr.skill_id,
                    rating=sr.rating,
                    notes=sr.notes,
                )
            )

    for field in (
        "assessment_date",
        "overall_rating",
        "observations",
        "mistakes_and_improvements",
        "next_lesson_recommendations",
        "safety_concerns",
    ):
        if field in updates:
            setattr(assessment, field, updates[field])

    db.commit()
    return _serialize_assessment(db, _get_assessment_loaded(db, lesson_id))


def list_enrollment_assessments(db: Session, enrollment_id: UUID) -> list[AssessmentResponse]:
    if db.get(Enrollment, enrollment_id) is None:
        raise NotFoundError("Enrollment not found.")
    rows = db.scalars(
        select(LessonAssessment)
        .options(selectinload(LessonAssessment.skill_ratings).selectinload(LessonSkillRating.skill))
        .where(LessonAssessment.enrollment_id == enrollment_id)
        .order_by(LessonAssessment.assessment_date.desc(), LessonAssessment.created_at.desc())
    ).all()
    return [_serialize_assessment(db, a) for a in rows]


def _serialize_readiness(db: Session, row: LearnerReadiness) -> ReadinessResponse:
    ins = db.get(Instructor, row.assessed_by_instructor_id)
    return ReadinessResponse(
        id=row.id,
        enrollment_id=row.enrollment_id,
        assessed_by_instructor_id=row.assessed_by_instructor_id,
        instructor_name=ins.full_name if ins else None,
        assessment_date=row.assessment_date,
        readiness_status=ReadinessStatus(row.readiness_status),
        reason=row.reason,
        recommended_additional_lessons=row.recommended_additional_lessons,
        notes=row.notes,
        recorded_by_user_id=row.recorded_by_user_id,
        assessed_at=row.assessed_at,
    )


def record_readiness(
    db: Session,
    enrollment_id: UUID,
    payload: ReadinessCreate,
    recorded_by_user_id: UUID,
) -> ReadinessResponse:
    if db.get(Enrollment, enrollment_id) is None:
        raise NotFoundError("Enrollment not found.")
    if db.get(Instructor, payload.assessed_by_instructor_id) is None:
        raise NotFoundError("Instructor not found.")

    row = LearnerReadiness(
        enrollment_id=enrollment_id,
        assessed_by_instructor_id=payload.assessed_by_instructor_id,
        assessment_date=payload.assessment_date or date.today(),
        readiness_status=payload.readiness_status.value,
        reason=payload.reason,
        recommended_additional_lessons=payload.recommended_additional_lessons,
        notes=payload.notes,
        recorded_by_user_id=recorded_by_user_id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_readiness(db, row)


def list_readiness_history(db: Session, enrollment_id: UUID) -> list[ReadinessResponse]:
    if db.get(Enrollment, enrollment_id) is None:
        raise NotFoundError("Enrollment not found.")
    rows = db.scalars(
        select(LearnerReadiness)
        .where(LearnerReadiness.enrollment_id == enrollment_id)
        .order_by(LearnerReadiness.assessed_at.desc(), LearnerReadiness.id.desc())
    ).all()
    return [_serialize_readiness(db, r) for r in rows]


def _serialize_training_session(db: Session, row: TrainingSession) -> TrainingSessionResponse:
    ins = db.get(Instructor, row.instructor_id) if row.instructor_id else None
    return TrainingSessionResponse(
        id=row.id,
        enrollment_id=row.enrollment_id,
        session_type=row.session_type,
        session_date=row.session_date,
        duration_minutes=row.duration_minutes,
        instructor_id=row.instructor_id,
        instructor_name=ins.full_name if ins else None,
        attendance_status=row.attendance_status,
        completion_status=row.completion_status,
        notes=row.notes,
        recorded_by_user_id=row.recorded_by_user_id,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def create_training_session(
    db: Session,
    enrollment_id: UUID,
    payload: TrainingSessionCreate,
    recorded_by_user_id: UUID,
) -> TrainingSessionResponse:
    if db.get(Enrollment, enrollment_id) is None:
        raise NotFoundError("Enrollment not found.")
    if payload.instructor_id is not None and db.get(Instructor, payload.instructor_id) is None:
        raise NotFoundError("Instructor not found.")

    row = TrainingSession(
        enrollment_id=enrollment_id,
        session_type=payload.session_type.value,
        session_date=payload.session_date,
        duration_minutes=payload.duration_minutes,
        instructor_id=payload.instructor_id,
        attendance_status=payload.attendance_status.value,
        completion_status=payload.completion_status.value,
        notes=payload.notes,
        recorded_by_user_id=recorded_by_user_id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_training_session(db, row)


def list_training_sessions(db: Session, enrollment_id: UUID) -> list[TrainingSessionResponse]:
    if db.get(Enrollment, enrollment_id) is None:
        raise NotFoundError("Enrollment not found.")
    rows = db.scalars(
        select(TrainingSession)
        .where(TrainingSession.enrollment_id == enrollment_id)
        .order_by(TrainingSession.session_date.desc(), TrainingSession.created_at.desc())
    ).all()
    return [_serialize_training_session(db, r) for r in rows]


def update_training_session(
    db: Session,
    session_id: UUID,
    payload: TrainingSessionUpdate,
) -> TrainingSessionResponse:
    row = db.get(TrainingSession, session_id)
    if row is None:
        raise NotFoundError("Training session not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "instructor_id" in updates and updates["instructor_id"] is not None:
        if db.get(Instructor, updates["instructor_id"]) is None:
            raise NotFoundError("Instructor not found.")

    for field in ("session_date", "duration_minutes", "attendance_status", "completion_status"):
        if field in updates and updates[field] is None:
            raise ConflictError(f"Field '{field}' cannot be null.")

    for field, value in updates.items():
        setattr(row, field, value.value if hasattr(value, "value") else value)

    db.commit()
    db.refresh(row)
    return _serialize_training_session(db, row)


def get_enrollment_progress(db: Session, enrollment_id: UUID) -> EnrollmentProgressResponse:
    """Aggregate real completed lesson counts (by status), skill progression, readiness, and simulator/theory counts."""
    enrollment = db.get(Enrollment, enrollment_id)
    if enrollment is None:
        raise NotFoundError("Enrollment not found.")
    learner = db.get(Learner, enrollment.learner_id)
    course = db.get(Course, enrollment.course_id)

    # Actual lesson status counts (NOT total - remaining!)
    status_rows = db.execute(
        select(Lesson.status, func.count(Lesson.id))
        .where(Lesson.enrollment_id == enrollment_id)
        .group_by(Lesson.status)
    ).all()
    status_counts = {r[0]: int(r[1]) for r in status_rows}

    # Completed theory & simulator sessions
    training_rows = db.execute(
        select(TrainingSession.session_type, func.count(TrainingSession.id))
        .where(
            TrainingSession.enrollment_id == enrollment_id,
            TrainingSession.completion_status == TrainingCompletionStatus.COMPLETED.value,
        )
        .group_by(TrainingSession.session_type)
    ).all()
    training_counts = {r[0]: int(r[1]) for r in training_rows}

    # Assessments & skill rating histories (chronological for progression)
    assessments_raw = db.scalars(
        select(LessonAssessment)
        .options(selectinload(LessonAssessment.skill_ratings).selectinload(LessonSkillRating.skill))
        .where(LessonAssessment.enrollment_id == enrollment_id)
        .order_by(LessonAssessment.assessment_date.asc(), LessonAssessment.created_at.asc())
    ).all()

    skill_buckets: dict[UUID, dict] = {}
    for a in assessments_raw:
        for sr in a.skill_ratings:
            bucket = skill_buckets.setdefault(
                sr.skill_id,
                {
                    "skill_id": sr.skill_id,
                    "skill_code": sr.skill.code,
                    "skill_name": sr.skill.name,
                    "history": [],
                },
            )
            bucket["history"].append(
                {
                    "date": a.assessment_date.isoformat(),
                    "rating": sr.rating,
                    "lesson_id": str(a.lesson_id),
                    "notes": sr.notes,
                }
            )

    latest_skills: list[LatestSkillProgress] = []
    for data in skill_buckets.values():
        hist = data["history"]
        latest_entry = hist[-1]
        prev_entry = hist[-2] if len(hist) >= 2 else None
        latest_skills.append(
            LatestSkillProgress(
                skill_id=data["skill_id"],
                skill_code=data["skill_code"],
                skill_name=data["skill_name"],
                latest_rating=latest_entry["rating"],
                previous_rating=prev_entry["rating"] if prev_entry else None,
                last_assessed_date=date.fromisoformat(latest_entry["date"]),
                needs_practice=latest_entry["rating"] <= 3,
                history=hist,
            )
        )
    latest_skills.sort(key=lambda s: (s.latest_rating, s.skill_name))
    skills_needing = [s for s in latest_skills if s.needs_practice]

    # Suggested indicator based purely on numeric skill ratings (NOT a legal readiness verdict)
    if not latest_skills:
        suggested = ReadinessStatus.NOT_ASSESSED.value
    else:
        avg = sum(s.latest_rating for s in latest_skills) / len(latest_skills)
        if avg >= 4.0 and all(s.latest_rating >= 3 for s in latest_skills):
            suggested = ReadinessStatus.READY.value
        elif avg >= 3.0:
            suggested = ReadinessStatus.ALMOST_READY.value
        else:
            suggested = ReadinessStatus.NEEDS_PRACTICE.value

    readiness_rows = list_readiness_history(db, enrollment_id)
    latest_readiness = readiness_rows[0] if readiness_rows else None

    return EnrollmentProgressResponse(
        enrollment_id=enrollment.id,
        learner_id=enrollment.learner_id,
        learner_name=learner.full_name if learner else "",
        course_id=enrollment.course_id,
        course_name=course.name if course else "",
        vehicle_type=VehicleType(enrollment.vehicle_type),
        total_allocated_lessons=enrollment.total_lessons,
        completed_practical_lessons=status_counts.get("COMPLETED", 0),
        scheduled_lessons=status_counts.get("SCHEDULED", 0) + status_counts.get("IN_PROGRESS", 0),
        cancelled_lessons=status_counts.get("CANCELLED", 0),
        cancelled_late_lessons=status_counts.get("CANCELLED_LATE", 0),
        no_show_lessons=status_counts.get("NO_SHOW", 0),
        consumed_credits=enrollment.consumed_lessons,
        remaining_credits=enrollment.remaining_lessons,
        reserved_credits=enrollment.reserved_lessons,
        available_credits=enrollment.available_lessons,
        simulator_sessions_entitled=course.simulator_sessions if course else 0,
        simulator_sessions_completed=training_counts.get(TrainingSessionType.SIMULATOR.value, 0),
        theory_sessions_completed=training_counts.get(TrainingSessionType.THEORY.value, 0),
        latest_readiness=latest_readiness,
        suggested_readiness_indicator=suggested,
        latest_skills=latest_skills,
        skills_requiring_practice=skills_needing,
        assessments=[_serialize_assessment(db, a) for a in reversed(assessments_raw)],
    )

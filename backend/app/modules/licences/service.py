import calendar
from datetime import date, datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from backend.app.config import settings
from backend.app.core.constants import VehicleType
from backend.app.core.exceptions import ConflictError, NotFoundError
from backend.app.database import utc_now
from backend.app.modules.courses.models import Course
from backend.app.modules.documents.models import DocumentVerificationStatus, LearnerDocument
from backend.app.modules.enrollments.models import Enrollment
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.learners.models import Learner
from backend.app.modules.licences.models import (
    DrivingTestAttempt,
    DrivingTestStatus,
    GovernmentFeeRecord,
    LearnerLicence,
    LicenceApplication,
    LicenceApplicationStatus,
    LicenceStatusHistory,
    PermanentLicence,
    ServiceMode,
)
from backend.app.modules.licences.schemas import (
    DrivingTestCreate,
    DrivingTestReschedule,
    DrivingTestResponse,
    DrivingTestResultRequest,
    EligibilityResponse,
    GovernmentFeeCreate,
    LearnerLicenceResponse,
    LearnerLicenceUpsert,
    LicenceApplicationCreate,
    LicenceApplicationResponse,
    LicenceApplicationUpdate,
    LicenceHistoryResponse,
    PermanentLicenceCreate,
    PermanentLicenceResponse,
)
from backend.app.modules.progress.models import LearnerReadiness, ReadinessStatus
from backend.app.modules.scheduling.models import BLOCKING, Lesson
from backend.app.modules.vehicles.models import Vehicle


# Centralized calendar-month arithmetic (NOT a 180-day approximation)
def add_calendar_months(start_date: date, months: int) -> date:
    total_months = start_date.month - 1 + months
    year = start_date.year + total_months // 12
    month = total_months % 12 + 1
    day = min(start_date.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def compute_ll_dates(issue_date: date, official_expiry_date: date | None = None) -> tuple[date, date, date]:
    earliest_test_date = issue_date + timedelta(days=settings.ll_min_test_days)
    suggested_expiry_date = add_calendar_months(issue_date, settings.ll_validity_months)
    expiry_date = official_expiry_date or suggested_expiry_date
    return earliest_test_date, suggested_expiry_date, expiry_date


def _ll_validity(ll: LearnerLicence, on_date: date) -> tuple[int, int, str]:
    days_until_eligible = max(0, (ll.earliest_test_date - on_date).days)
    days_until_expiry = (ll.expiry_date - on_date).days
    if on_date > ll.expiry_date:
        validity = "EXPIRED"
    elif days_until_expiry <= 30:
        validity = "EXPIRING_SOON"
    elif on_date < ll.earliest_test_date:
        validity = "WAITING_PERIOD"
    else:
        validity = "VALID_ELIGIBLE"
    return days_until_eligible, days_until_expiry, validity


ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "DOCUMENTS_PENDING": {"DOCUMENTS_VERIFIED", "LL_ISSUED"},
    "DOCUMENTS_VERIFIED": {"LL_APPLICATION_SUBMITTED", "LL_ISSUED"},
    "LL_APPLICATION_SUBMITTED": {"LL_ISSUED"},
    "LL_ISSUED": {"TRAINING_IN_PROGRESS", "READY_FOR_TEST", "TEST_BOOKED"},
    "TRAINING_IN_PROGRESS": {"READY_FOR_TEST", "TEST_BOOKED"},
    "READY_FOR_TEST": {"TEST_BOOKED", "TRAINING_IN_PROGRESS"},
    "TEST_BOOKED": {"TEST_PASSED", "TEST_FAILED", "READY_FOR_TEST"},
    "TEST_FAILED": {"TRAINING_IN_PROGRESS", "READY_FOR_TEST", "TEST_BOOKED"},
    "TEST_PASSED": {"DL_APPLICATION_SUBMITTED", "DL_ISSUED"},
    "DL_APPLICATION_SUBMITTED": {"DL_ISSUED"},
    "DL_ISSUED": {"CLOSED"},
    "CLOSED": set(),
}


def _record_status(
    db: Session,
    app: LicenceApplication,
    new_status: str,
    user_id: UUID,
    reason: str | None = None,
) -> None:
    prev = app.status
    if prev == new_status:
        return
    app.status = new_status
    db.add(
        LicenceStatusHistory(
            application_id=app.id,
            previous_status=prev,
            new_status=new_status,
            reason=reason,
            changed_by_user_id=user_id,
        )
    )


def _serialize_ll(ll: LearnerLicence | None, on_date: date | None = None) -> LearnerLicenceResponse | None:
    if ll is None:
        return None
    ref_date = on_date or date.today()
    days_elig, days_exp, validity = _ll_validity(ll, ref_date)
    return LearnerLicenceResponse(
        id=ll.id,
        application_id=ll.application_id,
        learner_id=ll.learner_id,
        licence_category=VehicleType(ll.licence_category),
        application_reference=ll.application_reference,
        application_date=ll.application_date,
        licence_number=ll.licence_number,
        issue_date=ll.issue_date,
        suggested_expiry_date=ll.suggested_expiry_date,
        expiry_date=ll.expiry_date,
        earliest_test_date=ll.earliest_test_date,
        issuing_authority=ll.issuing_authority,
        document_id=ll.document_id,
        notes=ll.notes,
        days_until_eligible=days_elig,
        days_until_expiry=days_exp,
        validity_status=validity,
    )


def _serialize_test(db: Session, t: DrivingTestAttempt) -> DrivingTestResponse:
    ins = db.get(Instructor, t.instructor_id) if t.instructor_id else None
    veh = db.get(Vehicle, t.vehicle_id)
    return DrivingTestResponse(
        id=t.id,
        application_id=t.application_id,
        learner_id=t.learner_id,
        enrollment_id=t.enrollment_id,
        external_reference=t.external_reference,
        rto_centre=t.rto_centre,
        appointment_time=t.appointment_time,
        end_time=t.end_time,
        instructor_id=t.instructor_id,
        instructor_name=ins.full_name if ins else None,
        vehicle_id=t.vehicle_id,
        vehicle_label=f"{veh.name} ({veh.registration_number})" if veh else None,
        vehicle_override_reason=t.vehicle_override_reason,
        attempt_number=t.attempt_number,
        status=DrivingTestStatus(t.status),
        result_date=t.result_date,
        examiner_feedback=t.examiner_feedback,
        failure_reason=t.failure_reason,
        recommended_extra_lessons=t.recommended_extra_lessons,
        notes=t.notes,
        created_at=t.created_at,
    )


def _serialize_app(db: Session, app: LicenceApplication, on_date: date | None = None) -> LicenceApplicationResponse:
    learner = db.get(Learner, app.learner_id)
    course_name = None
    if app.enrollment_id:
        enr = db.get(Enrollment, app.enrollment_id)
        if enr:
            course = db.get(Course, enr.course_id)
            course_name = course.name if course else None
    return LicenceApplicationResponse(
        id=app.id,
        learner_id=app.learner_id,
        learner_name=learner.full_name if learner else None,
        enrollment_id=app.enrollment_id,
        course_name=course_name,
        licence_category=VehicleType(app.licence_category),
        service_mode=ServiceMode(app.service_mode),
        status=LicenceApplicationStatus(app.status),
        external_reference=app.external_reference,
        existing_ll_holder=app.existing_ll_holder,
        readiness_override_reason=app.readiness_override_reason,
        notes=app.notes,
        created_at=app.created_at,
        updated_at=app.updated_at,
        learner_licence=_serialize_ll(app.learner_licence, on_date),
        permanent_licence=PermanentLicenceResponse.model_validate(app.permanent_licence) if app.permanent_licence else None,
        driving_tests=[_serialize_test(db, t) for t in app.driving_tests],
        government_fees=[f for f in app.government_fees],
        history=[LicenceHistoryResponse.model_validate(h) for h in app.history],
    )


def _load_app_or_404(db: Session, app_id: UUID) -> LicenceApplication:
    app = db.scalar(
        select(LicenceApplication)
        .options(
            selectinload(LicenceApplication.learner_licence),
            selectinload(LicenceApplication.permanent_licence),
            selectinload(LicenceApplication.driving_tests),
            selectinload(LicenceApplication.government_fees),
            selectinload(LicenceApplication.history),
        )
        .where(LicenceApplication.id == app_id),
        execution_options={"populate_existing": True},
    )
    if app is None:
        raise NotFoundError("Licence application not found.")
    return app


def create_application(
    db: Session, payload: LicenceApplicationCreate, user_id: UUID
) -> LicenceApplicationResponse:
    learner = db.get(Learner, payload.learner_id)
    if learner is None:
        raise NotFoundError("Learner not found.")

    # Derive service mode from course benefit flags (NEVER from hardcoded course name!)
    service_mode = ServiceMode.TRACKING_ONLY.value
    if payload.enrollment_id is not None:
        enr = db.get(Enrollment, payload.enrollment_id)
        if enr is None or enr.learner_id != learner.id:
            raise NotFoundError("Enrollment not found for this learner.")
        course = db.get(Course, enr.course_id)
        if course and (course.includes_licence_service or course.includes_rto_booking or course.includes_test_vehicle):
            service_mode = ServiceMode.ASSISTED.value

    existing = db.scalar(
        select(LicenceApplication.id).where(
            LicenceApplication.learner_id == learner.id,
            LicenceApplication.licence_category == payload.licence_category.value,
            LicenceApplication.status.notin_(["DL_ISSUED", "CLOSED"]),
        )
    )
    if existing is not None:
        raise ConflictError(
            f"An active {payload.licence_category.value} licence application already exists for {learner.full_name}."
        )

    app = LicenceApplication(
        learner_id=learner.id,
        enrollment_id=payload.enrollment_id,
        licence_category=payload.licence_category.value,
        service_mode=service_mode,
        status=LicenceApplicationStatus.DOCUMENTS_PENDING.value,
        external_reference=payload.external_reference,
        existing_ll_holder=payload.existing_ll_holder,
        notes=payload.notes,
    )
    db.add(app)
    try:
        db.flush()
        db.add(
            LicenceStatusHistory(
                application_id=app.id,
                previous_status=None,
                new_status=app.status,
                reason="Application created"
                + (" (existing LL holder)" if payload.existing_ll_holder else ""),
                changed_by_user_id=user_id,
            )
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("Duplicate active licence application for this learner and category.") from exc

    return _serialize_app(db, _load_app_or_404(db, app.id))


def list_applications(
    db: Session,
    *,
    search: str | None = None,
    status: LicenceApplicationStatus | None = None,
    licence_category: VehicleType | None = None,
    learner_id: UUID | None = None,
) -> list[LicenceApplicationResponse]:
    stmt = select(LicenceApplication).options(
        selectinload(LicenceApplication.learner_licence),
        selectinload(LicenceApplication.permanent_licence),
        selectinload(LicenceApplication.driving_tests),
        selectinload(LicenceApplication.government_fees),
        selectinload(LicenceApplication.history),
    )
    if status is not None:
        stmt = stmt.where(LicenceApplication.status == status.value)
    if licence_category is not None:
        stmt = stmt.where(LicenceApplication.licence_category == licence_category.value)
    if learner_id is not None:
        stmt = stmt.where(LicenceApplication.learner_id == learner_id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        stmt = stmt.join(Learner, Learner.id == LicenceApplication.learner_id).where(
            or_(
                Learner.full_name.ilike(term),
                Learner.phone.ilike(term),
                LicenceApplication.external_reference.ilike(term),
            )
        )
    rows = db.scalars(stmt.order_by(LicenceApplication.created_at.desc())).all()
    return [_serialize_app(db, r) for r in rows]


def get_application(db: Session, app_id: UUID) -> LicenceApplicationResponse:
    return _serialize_app(db, _load_app_or_404(db, app_id))


def update_application(
    db: Session, app_id: UUID, payload: LicenceApplicationUpdate, user_id: UUID
) -> LicenceApplicationResponse:
    app = _load_app_or_404(db, app_id)
    updates = payload.model_dump(exclude_unset=True)

    if "status" in updates and payload.status is not None:
        target = payload.status.value
        if target != app.status:
            allowed = ALLOWED_TRANSITIONS.get(app.status, set())
            if target not in allowed:
                raise ConflictError(
                    f"Invalid status transition from '{app.status}' to '{target}'."
                )
            if target == "CLOSED" and app.permanent_licence is None:
                raise ConflictError("Record permanent licence details before closing the application.")
            _record_status(db, app, target, user_id, payload.status_reason)

    for field in ("external_reference", "readiness_override_reason", "notes"):
        if field in updates:
            setattr(app, field, updates[field])

    db.commit()
    return _serialize_app(db, _load_app_or_404(db, app_id))


def upsert_learner_licence(
    db: Session, app_id: UUID, payload: LearnerLicenceUpsert, user_id: UUID
) -> LicenceApplicationResponse:
    app = _load_app_or_404(db, app_id)
    if payload.document_id is not None:
        doc = db.get(LearnerDocument, payload.document_id)
        if doc is None or doc.learner_id != app.learner_id:
            raise NotFoundError("Referenced learner document not found.")

    earliest_test, suggested_expiry, expiry = compute_ll_dates(payload.issue_date, payload.expiry_date)
    if expiry < payload.issue_date:
        raise ConflictError("Learner licence expiry date cannot be earlier than the issue date.")

    if app.learner_licence is None:
        ll = LearnerLicence(
            application_id=app.id,
            learner_id=app.learner_id,
            licence_category=app.licence_category,
            application_reference=payload.application_reference,
            application_date=payload.application_date,
            licence_number=payload.licence_number.strip().upper(),
            issue_date=payload.issue_date,
            suggested_expiry_date=suggested_expiry,
            expiry_date=expiry,
            earliest_test_date=earliest_test,
            issuing_authority=payload.issuing_authority,
            document_id=payload.document_id,
            notes=payload.notes,
        )
        db.add(ll)
    else:
        ll = app.learner_licence
        ll.application_reference = payload.application_reference
        ll.application_date = payload.application_date
        ll.licence_number = payload.licence_number.strip().upper()
        ll.issue_date = payload.issue_date
        ll.suggested_expiry_date = suggested_expiry
        ll.expiry_date = expiry
        ll.earliest_test_date = earliest_test
        ll.issuing_authority = payload.issuing_authority
        ll.document_id = payload.document_id
        ll.notes = payload.notes

    if app.status in ("DOCUMENTS_PENDING", "DOCUMENTS_VERIFIED", "LL_APPLICATION_SUBMITTED"):
        _record_status(db, app, "LL_ISSUED", user_id, f"Learner licence {ll.licence_number} recorded")

    db.commit()
    return _serialize_app(db, _load_app_or_404(db, app_id))


def get_eligibility(db: Session, app_id: UUID, on_date: date | None = None) -> EligibilityResponse:
    app = _load_app_or_404(db, app_id)
    ref_date = on_date or date.today()
    warnings: list[str] = []

    docs = db.scalars(
        select(LearnerDocument).where(
            LearnerDocument.learner_id == app.learner_id,
            LearnerDocument.is_current == True,
        )
    ).all()
    verified_count = sum(1 for d in docs if d.verification_status == DocumentVerificationStatus.VERIFIED.value)
    pending_count = sum(1 for d in docs if d.verification_status == DocumentVerificationStatus.PENDING.value)
    if verified_count == 0:
        warnings.append("No verified learner documents found yet.")

    completed_lessons = None
    latest_readiness_status = None
    readiness_confirmed = False
    if app.enrollment_id:
        completed_lessons = int(
            db.scalar(
                select(func.count(Lesson.id)).where(
                    Lesson.enrollment_id == app.enrollment_id,
                    Lesson.status == "COMPLETED",
                )
            )
            or 0
        )
        latest_r = db.scalar(
            select(LearnerReadiness)
            .where(LearnerReadiness.enrollment_id == app.enrollment_id)
            .order_by(LearnerReadiness.assessed_at.desc())
        )
        if latest_r:
            latest_readiness_status = latest_r.readiness_status
            readiness_confirmed = latest_r.readiness_status == ReadinessStatus.READY.value
    if not readiness_confirmed:
        warnings.append(
            "Instructor readiness is not confirmed as READY (school policy warning — separate from legal eligibility)."
        )

    ll = app.learner_licence
    if ll is None:
        return EligibilityResponse(
            application_id=app.id,
            licence_category=VehicleType(app.licence_category),
            has_learner_licence=False,
            is_legally_eligible_today=False,
            validity_status="MISSING",
            documents_verified_count=verified_count,
            documents_pending_count=pending_count,
            completed_practical_lessons=completed_lessons,
            latest_readiness_status=latest_readiness_status,
            training_readiness_confirmed=readiness_confirmed,
            warnings=["Learner licence must be recorded before booking an RTO driving test."] + warnings,
        )

    days_elig, days_exp, validity = _ll_validity(ll, ref_date)
    legally_eligible = ll.earliest_test_date <= ref_date <= ll.expiry_date
    if validity == "EXPIRED":
        warnings.insert(0, "Learner licence has expired.")
    elif validity == "EXPIRING_SOON":
        warnings.insert(0, f"Learner licence expires in {days_exp} day(s).")
    elif validity == "WAITING_PERIOD":
        warnings.insert(0, f"Minimum 30-day waiting period ends in {days_elig} day(s) ({ll.earliest_test_date}).")

    return EligibilityResponse(
        application_id=app.id,
        licence_category=VehicleType(app.licence_category),
        has_learner_licence=True,
        ll_issue_date=ll.issue_date,
        earliest_test_date=ll.earliest_test_date,
        ll_expiry_date=ll.expiry_date,
        is_legally_eligible_today=legally_eligible,
        days_until_eligible=days_elig,
        days_until_expiry=days_exp,
        validity_status=validity,
        documents_verified_count=verified_count,
        documents_pending_count=pending_count,
        completed_practical_lessons=completed_lessons,
        latest_readiness_status=latest_readiness_status,
        training_readiness_confirmed=readiness_confirmed,
        warnings=warnings,
    )


def _check_shared_resource_conflicts(
    db: Session,
    *,
    learner_id: UUID,
    vehicle_id: UUID,
    instructor_id: UUID | None,
    start_utc: datetime,
    end_utc: datetime,
    exclude_test_id: UUID | None = None,
) -> None:
    """Prevent overlapping RTO tests against BOTH practical lessons AND other RTO tests."""
    # Check practical lessons
    lesson_clash = db.scalars(
        select(Lesson).where(
            Lesson.status.in_(BLOCKING),
            Lesson.start_time < end_utc,
            Lesson.end_time > start_utc,
        )
    ).all()
    for ls in lesson_clash:
        if ls.learner_id == learner_id:
            raise ConflictError("Learner already has a scheduled practical lesson during this time.")
        if ls.vehicle_id == vehicle_id:
            raise ConflictError("Selected vehicle is already booked for a practical lesson during this time.")
        if instructor_id is not None and ls.instructor_id == instructor_id:
            raise ConflictError("Selected instructor is already booked for a practical lesson during this time.")

    # Check other scheduled driving test attempts
    test_stmt = select(DrivingTestAttempt).where(
        DrivingTestAttempt.status == DrivingTestStatus.SCHEDULED.value,
        DrivingTestAttempt.appointment_time < end_utc,
        DrivingTestAttempt.end_time > start_utc,
    )
    if exclude_test_id is not None:
        test_stmt = test_stmt.where(DrivingTestAttempt.id != exclude_test_id)
    for dt in db.scalars(test_stmt).all():
        if dt.learner_id == learner_id:
            raise ConflictError("Learner already has another RTO test scheduled during this time.")
        if dt.vehicle_id == vehicle_id:
            raise ConflictError("Selected vehicle is already reserved for another RTO test during this time.")
        if instructor_id is not None and dt.instructor_id == instructor_id:
            raise ConflictError("Selected instructor is already reserved for another RTO test during this time.")


def _validate_test_date_against_ll(ll: LearnerLicence, appt_date: date) -> None:
    if appt_date < ll.earliest_test_date:
        raise ConflictError(
            f"Appointment date ({appt_date}) is before the earliest eligible date ({ll.earliest_test_date})."
        )
    if appt_date > ll.expiry_date:
        raise ConflictError(
            f"Appointment date ({appt_date}) is after the learner licence expiry date ({ll.expiry_date})."
        )


def book_driving_test(
    db: Session, app_id: UUID, payload: DrivingTestCreate, user_id: UUID
) -> DrivingTestResponse:
    app = _load_app_or_404(db, app_id)
    if app.learner_licence is None:
        raise ConflictError("Learner licence must be recorded before booking an RTO driving test.")

    start_utc = payload.appointment_time.astimezone(timezone.utc)
    end_utc = start_utc + timedelta(minutes=payload.duration_minutes)
    appt_date = start_utc.date()

    _validate_test_date_against_ll(app.learner_licence, appt_date)

    # Check configured retest wait period after a FAILED attempt
    if settings.rto_retest_wait_days > 0:
        last_fail = db.scalar(
            select(DrivingTestAttempt)
            .where(
                DrivingTestAttempt.application_id == app.id,
                DrivingTestAttempt.status == DrivingTestStatus.FAILED.value,
            )
            .order_by(DrivingTestAttempt.result_date.desc())
        )
        if last_fail and last_fail.result_date:
            earliest_retest = last_fail.result_date.date() + timedelta(days=settings.rto_retest_wait_days)
            if appt_date < earliest_retest:
                raise ConflictError(f"Retest cannot be scheduled before {earliest_retest}.")

    # Lock learner, vehicle, and instructor consistently
    learner = db.get(Learner, app.learner_id, with_for_update=True)
    vehicle = db.get(Vehicle, payload.vehicle_id, with_for_update=True)
    if vehicle is None:
        raise NotFoundError("Vehicle not found.")
    if vehicle.status != "AVAILABLE":
        raise ConflictError(f"Vehicle '{vehicle.name}' is currently {vehicle.status}.")
    if vehicle.vehicle_type != app.licence_category:
        raise ConflictError(f"Vehicle type {vehicle.vehicle_type} does not match licence category {app.licence_category}.")
    if vehicle.vehicle_type == "CAR" and not vehicle.is_dual_control:
        raise ConflictError("Car driving test requires a dual-control school vehicle.")

    instructor = None
    if payload.instructor_id is not None:
        instructor = db.get(Instructor, payload.instructor_id, with_for_update=True)
        if instructor is None:
            raise NotFoundError("Instructor not found.")
        if instructor.status != "AVAILABLE":
            raise ConflictError(f"Instructor '{instructor.full_name}' is currently {instructor.status}.")
        if instructor.vehicle_qualification not in (app.licence_category, "BOTH"):
            raise ConflictError("Instructor qualification does not match licence category.")

    # Require reason if substituting a different vehicle from learner's usual practice vehicle
    if (
        learner
        and learner.assigned_vehicle_id
        and learner.assigned_vehicle_id != vehicle.id
        and not payload.vehicle_override_reason
    ):
        raise ConflictError(
            "Selected vehicle differs from the learner's assigned practice vehicle. "
            "Please provide vehicle_override_reason."
        )

    _check_shared_resource_conflicts(
        db,
        learner_id=app.learner_id,
        vehicle_id=vehicle.id,
        instructor_id=instructor.id if instructor else None,
        start_utc=start_utc,
        end_utc=end_utc,
    )

    attempt_num = (
        int(
            db.scalar(
                select(func.coalesce(func.max(DrivingTestAttempt.attempt_number), 0)).where(
                    DrivingTestAttempt.application_id == app.id
                )
            )
            or 0
        )
        + 1
    )

    attempt = DrivingTestAttempt(
        application_id=app.id,
        learner_id=app.learner_id,
        enrollment_id=app.enrollment_id,
        external_reference=payload.external_reference,
        rto_centre=payload.rto_centre.strip(),
        appointment_time=start_utc,
        end_time=end_utc,
        instructor_id=instructor.id if instructor else None,
        vehicle_id=vehicle.id,
        vehicle_override_reason=payload.vehicle_override_reason,
        attempt_number=attempt_num,
        status=DrivingTestStatus.SCHEDULED.value,
        notes=payload.notes,
    )
    db.add(attempt)
    if payload.readiness_override_reason:
        app.readiness_override_reason = payload.readiness_override_reason
    _record_status(db, app, "TEST_BOOKED", user_id, f"RTO test attempt #{attempt_num} booked at {attempt.rto_centre}")
    db.commit()
    db.refresh(attempt)
    return _serialize_test(db, attempt)


def reschedule_driving_test(
    db: Session, test_id: UUID, payload: DrivingTestReschedule
) -> DrivingTestResponse:
    attempt = db.get(DrivingTestAttempt, test_id, with_for_update=True)
    if attempt is None:
        raise NotFoundError("Driving test appointment not found.")
    if attempt.status != DrivingTestStatus.SCHEDULED.value:
        raise ConflictError("Only SCHEDULED driving test appointments can be rescheduled.")

    app = _load_app_or_404(db, attempt.application_id)
    start_utc = (payload.appointment_time or attempt.appointment_time).astimezone(timezone.utc)
    dur = payload.duration_minutes or int((attempt.end_time - attempt.appointment_time).total_seconds() // 60)
    end_utc = start_utc + timedelta(minutes=dur)
    _validate_test_date_against_ll(app.learner_licence, start_utc.date())

    veh_id = payload.vehicle_id or attempt.vehicle_id
    ins_id = payload.instructor_id if payload.instructor_id is not None else attempt.instructor_id

    veh = db.get(Vehicle, veh_id, with_for_update=True)
    if veh is None or veh.status != "AVAILABLE" or veh.vehicle_type != app.licence_category:
        raise ConflictError("Replacement vehicle is unavailable or incompatible.")
    if ins_id is not None:
        ins = db.get(Instructor, ins_id, with_for_update=True)
        if ins is None or ins.status != "AVAILABLE":
            raise ConflictError("Replacement instructor is unavailable.")

    _check_shared_resource_conflicts(
        db,
        learner_id=attempt.learner_id,
        vehicle_id=veh_id,
        instructor_id=ins_id,
        start_utc=start_utc,
        end_utc=end_utc,
        exclude_test_id=attempt.id,
    )

    attempt.appointment_time = start_utc
    attempt.end_time = end_utc
    attempt.vehicle_id = veh_id
    attempt.instructor_id = ins_id
    if payload.vehicle_override_reason is not None:
        attempt.vehicle_override_reason = payload.vehicle_override_reason
    if payload.notes is not None:
        attempt.notes = payload.notes
    db.commit()
    db.refresh(attempt)
    return _serialize_test(db, attempt)


def cancel_driving_test(db: Session, test_id: UUID, user_id: UUID, reason: str | None = None) -> DrivingTestResponse:
    attempt = db.get(DrivingTestAttempt, test_id, with_for_update=True)
    if attempt is None:
        raise NotFoundError("Driving test appointment not found.")
    if attempt.status != DrivingTestStatus.SCHEDULED.value:
        raise ConflictError("Only SCHEDULED appointments can be cancelled.")

    attempt.status = DrivingTestStatus.CANCELLED.value
    if reason:
        attempt.notes = reason
    app = _load_app_or_404(db, attempt.application_id)
    if app.status == "TEST_BOOKED":
        _record_status(db, app, "READY_FOR_TEST", user_id, f"Test attempt #{attempt.attempt_number} cancelled")
    db.commit()
    db.refresh(attempt)
    return _serialize_test(db, attempt)


def record_driving_test_result(
    db: Session, test_id: UUID, payload: DrivingTestResultRequest, user_id: UUID
) -> DrivingTestResponse:
    attempt = db.get(DrivingTestAttempt, test_id, with_for_update=True)
    if attempt is None:
        raise NotFoundError("Driving test appointment not found.")
    if attempt.status != DrivingTestStatus.SCHEDULED.value:
        raise ConflictError("Result has already been recorded or appointment is cancelled.")
    if payload.result not in (DrivingTestStatus.PASSED, DrivingTestStatus.FAILED, DrivingTestStatus.ABSENT):
        raise ConflictError("Result must be PASSED, FAILED, or ABSENT.")

    now = utc_now()
    if now < attempt.appointment_time:
        raise ConflictError("Cannot record a driving test result before the appointment time.")

    attempt.status = payload.result.value
    attempt.result_date = now
    attempt.examiner_feedback = payload.examiner_feedback
    attempt.failure_reason = payload.failure_reason
    attempt.recommended_extra_lessons = payload.recommended_extra_lessons
    if payload.notes:
        attempt.notes = payload.notes

    app = _load_app_or_404(db, attempt.application_id)
    if payload.result == DrivingTestStatus.PASSED:
        _record_status(db, app, "TEST_PASSED", user_id, f"Passed RTO test attempt #{attempt.attempt_number}")
    else:
        _record_status(
            db,
            app,
            "TEST_FAILED",
            user_id,
            f"RTO test attempt #{attempt.attempt_number}: {payload.result.value}",
        )

    db.commit()
    db.refresh(attempt)
    return _serialize_test(db, attempt)


def record_permanent_licence(
    db: Session, app_id: UUID, payload: PermanentLicenceCreate, user_id: UUID
) -> LicenceApplicationResponse:
    app = _load_app_or_404(db, app_id)
    if app.status not in ("TEST_PASSED", "DL_APPLICATION_SUBMITTED", "DL_ISSUED"):
        raise ConflictError("Permanent licence can only be recorded after passing the driving test.")
    if payload.document_id is not None:
        doc = db.get(LearnerDocument, payload.document_id)
        if doc is None or doc.learner_id != app.learner_id:
            raise NotFoundError("Referenced learner document not found.")

    if app.permanent_licence is None:
        pl = PermanentLicence(
            application_id=app.id,
            learner_id=app.learner_id,
            licence_number=payload.licence_number.strip().upper(),
            licence_category=app.licence_category,
            issue_date=payload.issue_date,
            expiry_date=payload.expiry_date,
            issuing_authority=payload.issuing_authority,
            document_id=payload.document_id,
            notes=payload.notes,
        )
        db.add(pl)
    else:
        pl = app.permanent_licence
        pl.licence_number = payload.licence_number.strip().upper()
        pl.issue_date = payload.issue_date
        pl.expiry_date = payload.expiry_date
        pl.issuing_authority = payload.issuing_authority
        pl.document_id = payload.document_id
        pl.notes = payload.notes

    _record_status(db, app, "DL_ISSUED", user_id, f"Permanent licence {pl.licence_number} issued")
    db.commit()
    return _serialize_app(db, _load_app_or_404(db, app_id))


def add_government_fee(
    db: Session, app_id: UUID, payload: GovernmentFeeCreate, user_id: UUID
) -> GovernmentFeeRecord:
    if db.get(LicenceApplication, app_id) is None:
        raise NotFoundError("Licence application not found.")
    rec = GovernmentFeeRecord(
        application_id=app_id,
        fee_type=payload.fee_type.strip(),
        amount=payload.amount,
        payment_date=payload.payment_date,
        receipt_reference=payload.receipt_reference,
        payment_status=payload.payment_status.value,
        notes=payload.notes,
        recorded_by_user_id=user_id,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return rec


def list_government_fees(db: Session, app_id: UUID) -> list[GovernmentFeeRecord]:
    if db.get(LicenceApplication, app_id) is None:
        raise NotFoundError("Licence application not found.")
    return list(
        db.scalars(
            select(GovernmentFeeRecord)
            .where(GovernmentFeeRecord.application_id == app_id)
            .order_by(GovernmentFeeRecord.created_at.desc())
        ).all()
    )

from datetime import date
from decimal import Decimal
import uuid
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from backend.app.core.exceptions import ConflictError, NotFoundError
from backend.app.modules.courses.models import Course, PricingType
from backend.app.modules.enrollments.models import (
    CreditTransactionType,
    Enrollment,
    EnrollmentStatus,
    LessonCreditTransaction,
)
from backend.app.modules.enrollments.schemas import (
    CreditSummaryResponse,
    EnrollmentCreate,
    ExtraLessonsRequest,
)
from backend.app.modules.learners.models import Learner


def _enrollment_load_options():
    return (
        selectinload(Enrollment.learner),
        selectinload(Enrollment.course),
    )


def create_enrollment(db: Session, payload: EnrollmentCreate) -> Enrollment:
    """Create a new enrollment, snapshot course terms, and record INITIAL_ALLOCATION."""
    learner = db.get(Learner, payload.learner_id)
    if learner is None:
        raise NotFoundError("Learner not found.")

    course = db.get(Course, payload.course_id)
    if course is None:
        raise NotFoundError("Course not found.")

    if not course.is_active:
        raise ConflictError(f"Course '{course.name}' is inactive and cannot accept new enrollments.")

    if course.requires_driving_licence and not payload.holds_driving_licence:
        raise ConflictError(
            f"Course '{course.name}' requires an explicit confirmation that the learner holds "
            "an existing permanent driving licence (a learner licence is not sufficient)."
        )

    existing_active = db.scalar(
        select(Enrollment.id).where(
            Enrollment.learner_id == learner.id,
            Enrollment.course_id == course.id,
            Enrollment.status == EnrollmentStatus.ACTIVE.value,
        )
    )
    if existing_active is not None:
        raise ConflictError(
            f"{learner.full_name} already has an active enrollment in '{course.name}'."
        )

    if course.pricing_type == PricingType.PACKAGE.value:
        if course.total_lessons is None or course.total_lessons <= 0:
            raise ConflictError("Package course is missing a valid lesson count.")
        allocated_lessons = course.total_lessons
        agreed_price = Decimal(course.price).quantize(Decimal("0.01"))
    else:
        if payload.lesson_quantity is None or payload.lesson_quantity <= 0:
            raise ConflictError(
                "PER_LESSON courses require a positive lesson_quantity at enrollment."
            )
        allocated_lessons = payload.lesson_quantity
        agreed_price = (Decimal(course.price) * payload.lesson_quantity).quantize(
            Decimal("0.01")
        )

    enrollment_id = uuid.uuid4()
    enrollment = Enrollment(
        id=enrollment_id,
        learner_id=learner.id,
        course_id=course.id,
        agreed_price=agreed_price,
        vehicle_type=course.vehicle_type,
        duration_minutes=course.duration_minutes,
        total_lessons=allocated_lessons,
        remaining_lessons=allocated_lessons,
        reserved_lessons=0,
        enrollment_date=payload.enrollment_date or date.today(),
        status=EnrollmentStatus.ACTIVE.value,
        notes=payload.notes,
    )
    txn = LessonCreditTransaction(
        enrollment_id=enrollment_id,
        lesson_id=None,
        transaction_type=CreditTransactionType.INITIAL_ALLOCATION.value,
        quantity=allocated_lessons,
        amount=agreed_price,
        idempotency_key=f"enrollment:{enrollment_id}:initial",
        notes=(
            f"Initial allocation for {course.code} ({course.pricing_type}, "
            f"{allocated_lessons} lesson(s))"
        ),
    )

    try:
        db.add(enrollment)
        db.flush()
        db.add(txn)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            "An active enrollment for this learner and course already exists."
        ) from exc

    return get_enrollment_or_404(db, enrollment_id)


def get_enrollment_or_404(db: Session, enrollment_id: UUID) -> Enrollment:
    stmt = (
        select(Enrollment)
        .options(*_enrollment_load_options())
        .where(Enrollment.id == enrollment_id)
    )
    enrollment = db.scalar(stmt)
    if enrollment is None:
        raise NotFoundError("Enrollment not found.")
    return enrollment


def list_enrollments(
    db: Session,
    *,
    search: str | None = None,
    course_id: UUID | None = None,
    learner_id: UUID | None = None,
    status: EnrollmentStatus | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Enrollment], int]:
    conditions = []

    if course_id is not None:
        conditions.append(Enrollment.course_id == course_id)
    if learner_id is not None:
        conditions.append(Enrollment.learner_id == learner_id)
    if status is not None:
        conditions.append(Enrollment.status == status.value)

    base_stmt = select(Enrollment)
    count_stmt = select(func.count(Enrollment.id))

    if search and search.strip():
        term = f"%{search.strip()}%"
        base_stmt = base_stmt.join(Enrollment.learner).join(Enrollment.course)
        count_stmt = count_stmt.join(Enrollment.learner).join(Enrollment.course)
        conditions.append(
            or_(
                Learner.full_name.ilike(term),
                Learner.phone.ilike(term),
                Course.name.ilike(term),
                Course.code.ilike(term),
            )
        )

    if conditions:
        count_stmt = count_stmt.where(*conditions)
        base_stmt = base_stmt.where(*conditions)

    total = int(db.scalar(count_stmt) or 0)
    items_stmt = (
        base_stmt.options(*_enrollment_load_options())
        .order_by(Enrollment.created_at.desc(), Enrollment.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    items = list(db.scalars(items_stmt).all())
    return items, total


def list_learner_enrollments(db: Session, learner_id: UUID) -> list[Enrollment]:
    learner = db.get(Learner, learner_id)
    if learner is None:
        raise NotFoundError("Learner not found.")
    stmt = (
        select(Enrollment)
        .options(*_enrollment_load_options())
        .where(Enrollment.learner_id == learner_id)
        .order_by(Enrollment.created_at.desc(), Enrollment.id.desc())
    )
    return list(db.scalars(stmt).all())


def get_credit_summary(db: Session, enrollment_id: UUID) -> CreditSummaryResponse:
    enrollment = get_enrollment_or_404(db, enrollment_id)
    return CreditSummaryResponse(
        enrollment_id=enrollment.id,
        status=EnrollmentStatus(enrollment.status),
        total_lessons=enrollment.total_lessons,
        remaining_lessons=enrollment.remaining_lessons,
        reserved_lessons=enrollment.reserved_lessons,
        available_lessons=enrollment.available_lessons,
        consumed_lessons=enrollment.consumed_lessons,
    )


def list_credit_transactions(
    db: Session, enrollment_id: UUID
) -> list[LessonCreditTransaction]:
    # Verify enrollment exists
    get_enrollment_or_404(db, enrollment_id)
    stmt = (
        select(LessonCreditTransaction)
        .where(LessonCreditTransaction.enrollment_id == enrollment_id)
        .order_by(LessonCreditTransaction.created_at.desc(), LessonCreditTransaction.id.desc())
    )
    return list(db.scalars(stmt).all())


def allocate_extra_lessons(
    db: Session,
    enrollment_id: UUID,
    payload: ExtraLessonsRequest,
) -> tuple[Enrollment, LessonCreditTransaction]:
    """Allocate additional lesson credits while preserving the original agreed_price."""
    try:
        enrollment = db.scalar(
            select(Enrollment).where(Enrollment.id == enrollment_id).with_for_update()
        )
        if enrollment is None:
            raise NotFoundError("Enrollment not found.")

        course = db.get(Course, enrollment.course_id)
        if course is None:
            raise NotFoundError("Associated course not found.")

        if enrollment.status == EnrollmentStatus.CANCELLED.value:
            raise ConflictError("Cannot allocate extra lessons to a CANCELLED enrollment.")

        if enrollment.status == EnrollmentStatus.COMPLETED.value:
            if not payload.reactivate_if_completed:
                raise ConflictError(
                    "Enrollment is COMPLETED. Set reactivate_if_completed=true to reactivate "
                    "and allocate additional lessons."
                )
            # Ensure no other active enrollment exists for same (learner, course)
            existing_active = db.scalar(
                select(Enrollment.id).where(
                    Enrollment.learner_id == enrollment.learner_id,
                    Enrollment.course_id == enrollment.course_id,
                    Enrollment.status == EnrollmentStatus.ACTIVE.value,
                    Enrollment.id != enrollment.id,
                )
            )
            if existing_active is not None:
                raise ConflictError(
                    "Cannot reactivate: learner already has another ACTIVE enrollment for this course."
                )
            enrollment.status = EnrollmentStatus.ACTIVE.value

        # Resolve authorized unit price
        if course.extra_lesson_price is not None:
            unit_price = Decimal(course.extra_lesson_price)
        elif course.pricing_type == PricingType.PER_LESSON.value:
            unit_price = Decimal(course.price)
        elif payload.unit_price is not None:
            unit_price = Decimal(payload.unit_price)
        else:
            raise ConflictError(
                "No extra_lesson_price is configured for this course. Provide an explicit unit_price."
            )

        if payload.unit_price is not None and (
            course.extra_lesson_price is None and course.pricing_type != PricingType.PER_LESSON.value
        ):
            unit_price = Decimal(payload.unit_price)

        amount = (unit_price * payload.quantity).quantize(Decimal("0.01"))
        idem_key = payload.idempotency_key or f"extra:{enrollment.id}:{uuid.uuid4()}"

        existing_key = db.scalar(
            select(LessonCreditTransaction.id).where(
                LessonCreditTransaction.idempotency_key == idem_key
            )
        )
        if existing_key is not None:
            raise ConflictError(
                f"Credit transaction with idempotency_key '{idem_key}' already exists."
            )

        enrollment.total_lessons += payload.quantity
        enrollment.remaining_lessons += payload.quantity
        # reserved_lessons and agreed_price remain untouched

        txn = LessonCreditTransaction(
            enrollment_id=enrollment.id,
            lesson_id=None,
            transaction_type=CreditTransactionType.EXTRA_ALLOCATION.value,
            quantity=payload.quantity,
            amount=amount,
            idempotency_key=idem_key,
            notes=payload.notes
            or f"Extra allocation: {payload.quantity} lesson(s) @ INR {unit_price:.2f} each",
        )
        db.add(txn)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            "Extra lesson allocation conflicts with existing enrollment or transaction state."
        ) from exc
    except Exception:
        db.rollback()
        raise

    db.refresh(txn)
    return get_enrollment_or_404(db, enrollment_id), txn


def cancel_enrollment(db: Session, enrollment_id: UUID) -> Enrollment:
    """Cancel an ACTIVE enrollment only if no reserved lessons remain outstanding."""
    enrollment = db.scalar(
        select(Enrollment).where(Enrollment.id == enrollment_id).with_for_update()
    )
    if enrollment is None:
        raise NotFoundError("Enrollment not found.")

    if enrollment.status != EnrollmentStatus.ACTIVE.value:
        raise ConflictError(f"Only ACTIVE enrollments can be cancelled (current: {enrollment.status}).")

    if enrollment.reserved_lessons > 0:
        raise ConflictError(
            f"Cannot cancel enrollment while {enrollment.reserved_lessons} lesson(s) remain reserved. "
            "Resolve upcoming lessons first."
        )

    enrollment.status = EnrollmentStatus.CANCELLED.value
    db.commit()
    return get_enrollment_or_404(db, enrollment_id)


def complete_enrollment(db: Session, enrollment_id: UUID) -> Enrollment:
    """Mark an ACTIVE enrollment COMPLETED when all credits are consumed and none are reserved."""
    enrollment = db.scalar(
        select(Enrollment).where(Enrollment.id == enrollment_id).with_for_update()
    )
    if enrollment is None:
        raise NotFoundError("Enrollment not found.")

    if enrollment.status != EnrollmentStatus.ACTIVE.value:
        raise ConflictError(f"Only ACTIVE enrollments can be completed (current: {enrollment.status}).")

    if enrollment.reserved_lessons > 0:
        raise ConflictError(
            f"Cannot complete enrollment while {enrollment.reserved_lessons} lesson(s) are still reserved."
        )

    if enrollment.remaining_lessons > 0:
        raise ConflictError(
            f"Cannot complete enrollment while {enrollment.remaining_lessons} lesson credit(s) remain unconsumed."
        )

    enrollment.status = EnrollmentStatus.COMPLETED.value
    db.commit()
    return get_enrollment_or_404(db, enrollment_id)

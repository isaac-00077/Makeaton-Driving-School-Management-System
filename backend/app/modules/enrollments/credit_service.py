"""
Reusable Lesson Credit Service (Round 2 integration contract).

Module path:
    backend.app.modules.enrollments.credit_service

Transaction ownership:
    Functions in this module DO NOT call `db.commit()` or `db.close()`.
    They call `db.flush()` after updating balances and appending ledger rows so
    the caller (e.g. the Lesson Scheduling service) can execute lesson creation
    and credit reservation/consumption atomically inside a single transaction.

Lock ordering:
    Every operation acquires a PostgreSQL row-level lock (`SELECT ... FOR UPDATE`)
    on the target `enrollments` row FIRST, then checks `lesson_credit_transactions`.
"""

from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.exceptions import ConflictError, NotFoundError
from backend.app.modules.enrollments.models import (
    CreditTransactionType,
    Enrollment,
    EnrollmentStatus,
    LessonCreditTransaction,
)


class EnrollmentNotFoundError(NotFoundError):
    """Raised when the referenced enrollment does not exist (maps to HTTP 404)."""


class EnrollmentStateError(ConflictError):
    """Raised when the enrollment is not in a valid state for credit mutation (HTTP 409)."""


class InsufficientCreditsError(ConflictError):
    """Raised when available lesson credits are zero (HTTP 409)."""


class DuplicateCreditTransactionError(ConflictError):
    """Raised when an idempotency_key has already been processed (HTTP 409)."""


class InvalidReservationStateError(ConflictError):
    """Raised when a reserve/release/consume operation violates lesson credit state (HTTP 409)."""


def _lock_enrollment(db: Session, enrollment_id: UUID) -> Enrollment:
    enrollment = db.scalar(
        select(Enrollment).where(Enrollment.id == enrollment_id).with_for_update()
    )
    if enrollment is None:
        raise EnrollmentNotFoundError("Enrollment not found.")
    return enrollment


def _ensure_unique_idempotency_key(db: Session, idempotency_key: str) -> None:
    cleaned = idempotency_key.strip()
    if not cleaned:
        raise ValueError("idempotency_key must be a nonempty string.")
    existing = db.scalar(
        select(LessonCreditTransaction.id).where(
            LessonCreditTransaction.idempotency_key == cleaned
        )
    )
    if existing is not None:
        raise DuplicateCreditTransactionError(
            f"Credit transaction with idempotency_key '{cleaned}' already exists."
        )


def _lesson_ledger_counts(
    db: Session, enrollment_id: UUID, lesson_id: UUID
) -> dict[str, int]:
    rows = db.execute(
        select(
            LessonCreditTransaction.transaction_type,
            func.coalesce(func.sum(LessonCreditTransaction.quantity), 0),
        )
        .where(
            LessonCreditTransaction.enrollment_id == enrollment_id,
            LessonCreditTransaction.lesson_id == lesson_id,
        )
        .group_by(LessonCreditTransaction.transaction_type)
    ).all()
    return {row[0]: int(row[1]) for row in rows}


def reserve_credit(
    db: Session,
    enrollment_id: UUID,
    lesson_id: UUID,
    idempotency_key: str,
    notes: str | None = None,
) -> LessonCreditTransaction:
    """
    Reserve exactly 1 unreserved credit for a booked lesson.

    Effects:
        - reserved_lessons += 1
        - remaining_lessons unchanged
        - appends RESERVE transaction
    """
    enrollment = _lock_enrollment(db, enrollment_id)
    _ensure_unique_idempotency_key(db, idempotency_key)

    if enrollment.status != EnrollmentStatus.ACTIVE.value:
        raise EnrollmentStateError(
            f"Cannot reserve credit on an enrollment with status '{enrollment.status}'."
        )

    counts = _lesson_ledger_counts(db, enrollment_id, lesson_id)
    active_reserved = (
        counts.get(CreditTransactionType.RESERVE.value, 0)
        - counts.get(CreditTransactionType.RELEASE.value, 0)
        - counts.get(CreditTransactionType.CONSUME_RESERVED.value, 0)
    )
    total_consumed = (
        counts.get(CreditTransactionType.CONSUME_RESERVED.value, 0)
        + counts.get(CreditTransactionType.CONSUME_UNRESERVED.value, 0)
    )
    if total_consumed > 0:
        raise InvalidReservationStateError(
            "Cannot reserve credit for a lesson whose credit has already been consumed."
        )
    if active_reserved > 0:
        raise InvalidReservationStateError(
            "This lesson already has an active credit reservation."
        )

    if enrollment.available_lessons <= 0:
        raise InsufficientCreditsError(
            "No available lesson credits remain to reserve."
        )

    enrollment.reserved_lessons += 1
    txn = LessonCreditTransaction(
        enrollment_id=enrollment.id,
        lesson_id=lesson_id,
        transaction_type=CreditTransactionType.RESERVE.value,
        quantity=1,
        amount=None,
        idempotency_key=idempotency_key.strip(),
        notes=notes,
    )
    db.add(txn)
    db.flush()
    return txn


def release_credit(
    db: Session,
    enrollment_id: UUID,
    lesson_id: UUID,
    idempotency_key: str,
    notes: str | None = None,
) -> LessonCreditTransaction:
    """
    Release exactly 1 reserved credit when a booked lesson is cancelled without penalty.

    Effects:
        - reserved_lessons -= 1
        - remaining_lessons unchanged
        - appends RELEASE transaction
    """
    enrollment = _lock_enrollment(db, enrollment_id)
    _ensure_unique_idempotency_key(db, idempotency_key)

    counts = _lesson_ledger_counts(db, enrollment_id, lesson_id)
    active_reserved = (
        counts.get(CreditTransactionType.RESERVE.value, 0)
        - counts.get(CreditTransactionType.RELEASE.value, 0)
        - counts.get(CreditTransactionType.CONSUME_RESERVED.value, 0)
    )
    if active_reserved <= 0:
        raise InvalidReservationStateError(
            "Cannot release credit: no active reservation exists for this lesson."
        )

    if enrollment.reserved_lessons <= 0:
        raise InvalidReservationStateError(
            "Cannot release credit: enrollment has no reserved credits."
        )

    enrollment.reserved_lessons -= 1
    txn = LessonCreditTransaction(
        enrollment_id=enrollment.id,
        lesson_id=lesson_id,
        transaction_type=CreditTransactionType.RELEASE.value,
        quantity=1,
        amount=None,
        idempotency_key=idempotency_key.strip(),
        notes=notes,
    )
    db.add(txn)
    db.flush()
    return txn


def consume_reserved_credit(
    db: Session,
    enrollment_id: UUID,
    lesson_id: UUID,
    idempotency_key: str,
    notes: str | None = None,
) -> LessonCreditTransaction:
    """
    Consume exactly 1 reserved credit when a lesson completes or cancels with penalty.

    Effects:
        - reserved_lessons -= 1
        - remaining_lessons -= 1
        - appends CONSUME_RESERVED transaction
    """
    enrollment = _lock_enrollment(db, enrollment_id)
    _ensure_unique_idempotency_key(db, idempotency_key)

    counts = _lesson_ledger_counts(db, enrollment_id, lesson_id)
    active_reserved = (
        counts.get(CreditTransactionType.RESERVE.value, 0)
        - counts.get(CreditTransactionType.RELEASE.value, 0)
        - counts.get(CreditTransactionType.CONSUME_RESERVED.value, 0)
    )
    if active_reserved <= 0:
        raise InvalidReservationStateError(
            "Cannot consume reserved credit: no active reservation exists for this lesson."
        )

    if enrollment.reserved_lessons <= 0 or enrollment.remaining_lessons <= 0:
        raise InsufficientCreditsError(
            "Enrollment lacks reserved/remaining credits to consume."
        )

    enrollment.reserved_lessons -= 1
    enrollment.remaining_lessons -= 1
    txn = LessonCreditTransaction(
        enrollment_id=enrollment.id,
        lesson_id=lesson_id,
        transaction_type=CreditTransactionType.CONSUME_RESERVED.value,
        quantity=1,
        amount=None,
        idempotency_key=idempotency_key.strip(),
        notes=notes,
    )
    db.add(txn)
    db.flush()
    return txn


def consume_unreserved_credit(
    db: Session,
    enrollment_id: UUID,
    lesson_id: UUID,
    idempotency_key: str,
    notes: str | None = None,
) -> LessonCreditTransaction:
    """
    Consume exactly 1 unreserved credit for an explicitly authorized non-booked lesson.

    Effects:
        - remaining_lessons -= 1
        - reserved_lessons unchanged
        - appends CONSUME_UNRESERVED transaction
    """
    enrollment = _lock_enrollment(db, enrollment_id)
    _ensure_unique_idempotency_key(db, idempotency_key)

    if enrollment.status != EnrollmentStatus.ACTIVE.value:
        raise EnrollmentStateError(
            f"Cannot consume credit on an enrollment with status '{enrollment.status}'."
        )

    counts = _lesson_ledger_counts(db, enrollment_id, lesson_id)
    total_consumed = (
        counts.get(CreditTransactionType.CONSUME_RESERVED.value, 0)
        + counts.get(CreditTransactionType.CONSUME_UNRESERVED.value, 0)
    )
    if total_consumed > 0:
        raise InvalidReservationStateError(
            "A lesson credit has already been consumed for this lesson."
        )
    active_reserved = (
        counts.get(CreditTransactionType.RESERVE.value, 0)
        - counts.get(CreditTransactionType.RELEASE.value, 0)
        - counts.get(CreditTransactionType.CONSUME_RESERVED.value, 0)
    )
    if active_reserved > 0:
        raise InvalidReservationStateError(
            "This lesson has an active reservation. Use consume_reserved_credit instead."
        )

    if enrollment.available_lessons <= 0:
        raise InsufficientCreditsError(
            "No available unreserved lesson credits remain to consume."
        )

    enrollment.remaining_lessons -= 1
    txn = LessonCreditTransaction(
        enrollment_id=enrollment.id,
        lesson_id=lesson_id,
        transaction_type=CreditTransactionType.CONSUME_UNRESERVED.value,
        quantity=1,
        amount=None,
        idempotency_key=idempotency_key.strip(),
        notes=notes,
    )
    db.add(txn)
    db.flush()
    return txn

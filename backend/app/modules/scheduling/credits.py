"""Only this boundary knows the enrollment team's import paths."""
from typing import Protocol
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import inspect, select
from sqlalchemy.orm import Session


class CreditPort(Protocol):
    def load(self, db: Session, enrollment_id: UUID, lock: bool): ...
    def apply(self, db: Session, enrollment, lesson_id: UUID, action: str): ...


class SharedCredits:
    def __init__(self, model, service):
        self.model = model
        self.operations = {
            "reserve": service.reserve_credit,
            "release": service.release_credit,
            "consume": service.consume_reserved_credit,
        }

    def load(self, db, enrollment_id, lock):
        stmt = select(self.model).where(self.model.id == enrollment_id)
        if lock:
            stmt = stmt.with_for_update().execution_options(populate_existing=True)
        return db.scalar(stmt)

    def apply(self, db, enrollment, lesson_id, action):
        key = f"lesson:{lesson_id}:{action}"
        before = (enrollment.remaining_lessons, enrollment.reserved_lessons)
        if before[0] < before[1] or before[1] < 0 or (action != "reserve" and before[1] == 0):
            raise HTTPException(409, "Inconsistent enrollment reservation. Check the credit ledger.")
        result = self.operations[action](db, enrollment.id, lesson_id, key)
        db.flush()
        db.refresh(enrollment)
        expected = (before[0] - int(action == "consume"),
                    before[1] + (1 if action == "reserve" else -1))
        if result is False or (enrollment.remaining_lessons, enrollment.reserved_lessons) != expected:
            raise HTTPException(409, "Credit operation did not update the reservation.")


def shared_credits(db):
    try:
        from backend.app.modules.enrollments.models import Enrollment
        from backend.app.modules.enrollments import credit_service
        adapter = SharedCredits(Enrollment, credit_service)
    except (ImportError, AttributeError) as exc:
        raise HTTPException(503, "Scheduling requires the enrollment model and credit service.") from exc
    inspector = inspect(db.connection())
    if not all(inspector.has_table(t) for t in ("enrollments", "lesson_credit_transactions", "lessons")):
        raise HTTPException(503, "Scheduling requires the enrollment and lessons migrations.")
    return adapter

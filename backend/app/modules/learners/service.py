from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from backend.app.core.constants import VehicleType
from backend.app.core.exceptions import ConflictError, NotFoundError
from backend.app.modules.learners.models import Learner, LearnerStatus
from backend.app.modules.learners.schemas import LearnerCreate, LearnerUpdate


def create_learner(db: Session, payload: LearnerCreate) -> Learner:
    """Register a new learner directly (without an enquiry link)."""
    learner = Learner(
        enquiry_id=None,
        full_name=payload.full_name,
        phone=payload.phone,
        email=str(payload.email) if payload.email is not None else None,
        date_of_birth=payload.date_of_birth,
        address=payload.address,
        preferred_vehicle=payload.preferred_vehicle.value,
        preferred_time=payload.preferred_time,
        pickup_address=payload.pickup_address,
        has_learner_licence=payload.has_learner_licence,
        preferred_instructor_gender=(
            payload.preferred_instructor_gender.value
            if payload.preferred_instructor_gender is not None
            else None
        ),
        status=LearnerStatus.ACTIVE.value,
        notes=payload.notes,
    )
    db.add(learner)
    db.commit()
    db.refresh(learner)
    return learner


def get_learner_or_404(db: Session, learner_id: UUID) -> Learner:
    """Retrieve a learner by UUID including its original enquiry if linked."""
    stmt = (
        select(Learner)
        .options(selectinload(Learner.enquiry))
        .where(Learner.id == learner_id)
    )
    learner = db.scalar(stmt)
    if learner is None:
        raise NotFoundError("Learner not found.")
    return learner


def list_learners(
    db: Session,
    *,
    search: str | None = None,
    status: LearnerStatus | None = None,
    vehicle_type: VehicleType | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Learner], int]:
    """List learners with search, filtering, and pagination."""
    conditions = []

    if search and search.strip():
        term = f"%{search.strip()}%"
        conditions.append(or_(Learner.full_name.ilike(term), Learner.phone.ilike(term)))

    if status is not None:
        conditions.append(Learner.status == status.value)

    if vehicle_type is not None:
        conditions.append(Learner.preferred_vehicle == vehicle_type.value)

    count_stmt = select(func.count(Learner.id))
    if conditions:
        count_stmt = count_stmt.where(*conditions)
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        select(Learner)
        .options(selectinload(Learner.enquiry))
        .order_by(Learner.created_at.desc(), Learner.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    if conditions:
        items_stmt = items_stmt.where(*conditions)

    items = list(db.scalars(items_stmt).all())
    return items, total


def update_learner(db: Session, learner_id: UUID, payload: LearnerUpdate) -> Learner:
    """Apply partial updates to a learner profile."""
    learner = get_learner_or_404(db, learner_id)
    updates = payload.model_dump(exclude_unset=True)

    for field in ("full_name", "phone", "preferred_vehicle", "has_learner_licence"):
        if field in updates and updates[field] is None:
            raise ConflictError(f"Field '{field}' cannot be null.")

    for field, value in updates.items():
        if field in ("preferred_vehicle", "preferred_instructor_gender") and value is not None:
            setattr(learner, field, value.value if hasattr(value, "value") else value)
        elif field == "email" and value is not None:
            setattr(learner, field, str(value))
        else:
            setattr(learner, field, value)

    db.commit()
    return get_learner_or_404(db, learner_id)


def deactivate_learner(db: Session, learner_id: UUID) -> Learner:
    """Mark a learner as INACTIVE (preserving historical record)."""
    learner = get_learner_or_404(db, learner_id)
    if learner.status == LearnerStatus.INACTIVE.value:
        return learner
    learner.status = LearnerStatus.INACTIVE.value
    db.commit()
    return get_learner_or_404(db, learner_id)


def reactivate_learner(db: Session, learner_id: UUID) -> Learner:
    """Mark an inactive learner back to ACTIVE."""
    learner = get_learner_or_404(db, learner_id)
    if learner.status == LearnerStatus.ACTIVE.value:
        return learner
    learner.status = LearnerStatus.ACTIVE.value
    db.commit()
    return get_learner_or_404(db, learner_id)

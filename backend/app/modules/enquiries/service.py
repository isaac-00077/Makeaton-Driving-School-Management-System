from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from backend.app.core.constants import VehicleType
from backend.app.core.exceptions import ConflictError, NotFoundError
from backend.app.modules.enquiries.models import Enquiry, EnquirySource, EnquiryStatus
from backend.app.modules.enquiries.schemas import (
    EnquiryCreate,
    EnquiryResponse,
    EnquiryUpdate,
)
from backend.app.modules.learners.models import Learner, LearnerStatus

# Allowed manual status transitions via PATCH (CONVERTED is exclusively handled by /convert)
ALLOWED_STATUS_TRANSITIONS: dict[EnquiryStatus, set[EnquiryStatus]] = {
    EnquiryStatus.NEW: {
        EnquiryStatus.NEW,
        EnquiryStatus.CONTACTED,
        EnquiryStatus.TRIAL_BOOKED,
        EnquiryStatus.LOST,
    },
    EnquiryStatus.CONTACTED: {
        EnquiryStatus.NEW,
        EnquiryStatus.CONTACTED,
        EnquiryStatus.TRIAL_BOOKED,
        EnquiryStatus.LOST,
    },
    EnquiryStatus.TRIAL_BOOKED: {
        EnquiryStatus.CONTACTED,
        EnquiryStatus.TRIAL_BOOKED,
        EnquiryStatus.LOST,
    },
    EnquiryStatus.LOST: {
        EnquiryStatus.NEW,
        EnquiryStatus.CONTACTED,
        EnquiryStatus.LOST,
    },
    EnquiryStatus.CONVERTED: set(),
}


def serialize_enquiry(enquiry: Enquiry) -> EnquiryResponse:
    """Map an Enquiry ORM instance (with optional loaded learner) to EnquiryResponse."""
    data = {
        "id": enquiry.id,
        "full_name": enquiry.full_name,
        "phone": enquiry.phone,
        "email": enquiry.email,
        "source": enquiry.source,
        "interested_vehicle": enquiry.interested_vehicle,
        "has_learner_licence": enquiry.has_learner_licence,
        "preferred_time": enquiry.preferred_time,
        "pickup_address": enquiry.pickup_address,
        "trial_required": enquiry.trial_required,
        "preferred_instructor_gender": enquiry.preferred_instructor_gender,
        "notes": enquiry.notes,
        "status": enquiry.status,
        "learner_id": enquiry.learner.id if enquiry.learner is not None else None,
        "created_at": enquiry.created_at,
        "updated_at": enquiry.updated_at,
    }
    return EnquiryResponse.model_validate(data)


def create_enquiry(db: Session, payload: EnquiryCreate) -> Enquiry:
    """Create a new enquiry with initial status NEW."""
    enquiry = Enquiry(
        full_name=payload.full_name,
        phone=payload.phone,
        email=str(payload.email) if payload.email is not None else None,
        source=payload.source.value,
        interested_vehicle=payload.interested_vehicle.value,
        has_learner_licence=payload.has_learner_licence,
        preferred_time=payload.preferred_time,
        pickup_address=payload.pickup_address,
        trial_required=payload.trial_required,
        preferred_instructor_gender=(
            payload.preferred_instructor_gender.value
            if payload.preferred_instructor_gender is not None
            else None
        ),
        notes=payload.notes,
        status=EnquiryStatus.NEW.value,
    )
    db.add(enquiry)
    db.commit()
    db.refresh(enquiry)
    return enquiry


def get_enquiry_or_404(db: Session, enquiry_id: UUID) -> Enquiry:
    """Retrieve an enquiry by UUID including any linked learner."""
    stmt = (
        select(Enquiry)
        .options(selectinload(Enquiry.learner))
        .where(Enquiry.id == enquiry_id)
    )
    enquiry = db.scalar(stmt)
    if enquiry is None:
        raise NotFoundError("Enquiry not found.")
    return enquiry


def list_enquiries(
    db: Session,
    *,
    search: str | None = None,
    status: EnquiryStatus | None = None,
    source: EnquirySource | None = None,
    vehicle_type: VehicleType | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Enquiry], int]:
    """List enquiries with search, filters, and pagination."""
    conditions = []

    if search and search.strip():
        term = f"%{search.strip()}%"
        conditions.append(or_(Enquiry.full_name.ilike(term), Enquiry.phone.ilike(term)))

    if status is not None:
        conditions.append(Enquiry.status == status.value)

    if source is not None:
        conditions.append(Enquiry.source == source.value)

    if vehicle_type is not None:
        conditions.append(Enquiry.interested_vehicle == vehicle_type.value)

    count_stmt = select(func.count(Enquiry.id))
    if conditions:
        count_stmt = count_stmt.where(*conditions)
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        select(Enquiry)
        .options(selectinload(Enquiry.learner))
        .order_by(Enquiry.created_at.desc(), Enquiry.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    if conditions:
        items_stmt = items_stmt.where(*conditions)

    items = list(db.scalars(items_stmt).all())
    return items, total


def update_enquiry(db: Session, enquiry_id: UUID, payload: EnquiryUpdate) -> Enquiry:
    """Update enquiry details and enforce status transition rules."""
    enquiry = get_enquiry_or_404(db, enquiry_id)
    updates = payload.model_dump(exclude_unset=True)

    for field in (
        "full_name",
        "phone",
        "source",
        "interested_vehicle",
        "has_learner_licence",
        "trial_required",
        "status",
    ):
        if field in updates and updates[field] is None:
            raise ConflictError(f"Field '{field}' cannot be null.")

    if "status" in updates and updates["status"] is not None:
        current_status = EnquiryStatus(enquiry.status)
        target_status = EnquiryStatus(updates["status"])

        if target_status == EnquiryStatus.CONVERTED:
            raise ConflictError(
                "Status CONVERTED can only be set through the enquiry conversion endpoint."
            )

        if current_status == EnquiryStatus.CONVERTED:
            raise ConflictError(
                "Converted enquiries cannot change status to preserve conversion history."
            )

        allowed = ALLOWED_STATUS_TRANSITIONS.get(current_status, set())
        if target_status not in allowed:
            raise ConflictError(
                f"Invalid status transition from {current_status.value} to {target_status.value}."
            )

    for field, value in updates.items():
        if field in (
            "source",
            "interested_vehicle",
            "preferred_instructor_gender",
            "status",
        ) and value is not None:
            setattr(enquiry, field, value.value if hasattr(value, "value") else value)
        elif field == "email" and value is not None:
            setattr(enquiry, field, str(value))
        else:
            setattr(enquiry, field, value)

    db.commit()
    return get_enquiry_or_404(db, enquiry_id)


def convert_enquiry_to_learner(db: Session, enquiry_id: UUID) -> Learner:
    """
    Atomically convert an enquiry into an active learner.

    Uses PostgreSQL row-level locking (SELECT ... FOR UPDATE) plus the unique
    constraint on learners.enquiry_id to prevent duplicate concurrent conversions.
    """
    try:
        # Row-level lock ensures simultaneous requests serialize safely
        enquiry = db.scalar(
            select(Enquiry).where(Enquiry.id == enquiry_id).with_for_update()
        )
        if enquiry is None:
            raise NotFoundError("Enquiry not found.")

        if enquiry.status == EnquiryStatus.CONVERTED.value:
            raise ConflictError("This enquiry has already been converted to a learner.")

        existing_learner = db.scalar(
            select(Learner.id).where(Learner.enquiry_id == enquiry.id)
        )
        if existing_learner is not None:
            raise ConflictError("A learner record already exists for this enquiry.")

        if enquiry.status == EnquiryStatus.LOST.value:
            raise ConflictError(
                "Cannot convert a LOST enquiry. Reopen it to NEW or CONTACTED first."
            )

        learner = Learner(
            enquiry_id=enquiry.id,
            full_name=enquiry.full_name,
            phone=enquiry.phone,
            email=enquiry.email,
            date_of_birth=None,
            address=None,
            preferred_vehicle=enquiry.interested_vehicle,
            preferred_time=enquiry.preferred_time,
            pickup_address=enquiry.pickup_address,
            has_learner_licence=enquiry.has_learner_licence,
            preferred_instructor_gender=enquiry.preferred_instructor_gender,
            status=LearnerStatus.ACTIVE.value,
            notes=enquiry.notes,
        )
        enquiry.status = EnquiryStatus.CONVERTED.value

        db.add(learner)
        db.flush()
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("This enquiry has already been converted to a learner.") from exc
    except Exception:
        db.rollback()
        raise

    return db.scalar(
        select(Learner)
        .options(
            selectinload(Learner.enquiry),
            selectinload(Learner.assigned_instructor),
            selectinload(Learner.assigned_vehicle),
        )
        .where(Learner.id == learner.id)
    )

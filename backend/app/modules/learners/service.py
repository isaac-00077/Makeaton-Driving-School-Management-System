from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from backend.app.core.constants import VehicleType
from backend.app.core.exceptions import ConflictError, NotFoundError
from backend.app.modules.instructors.models import (
    Instructor,
    InstructorStatus,
    VehicleQualification,
)
from backend.app.modules.learners.models import Learner, LearnerStatus
from backend.app.modules.learners.schemas import (
    AssignedVehicleSummary,
    LearnerCreate,
    LearnerRecommendationsResponse,
    LearnerUpdate,
    RecommendedInstructor,
)
from backend.app.modules.vehicles.models import Vehicle, VehicleStatus


def _learner_load_options():
    return (
        selectinload(Learner.enquiry),
        selectinload(Learner.assigned_instructor),
        selectinload(Learner.assigned_vehicle),
    )


def _validate_instructor_assignment(
    db: Session,
    instructor_id: UUID,
    preferred_vehicle: str,
) -> Instructor:
    instructor = db.get(Instructor, instructor_id)
    if instructor is None:
        raise NotFoundError("Assigned instructor not found.")
    if instructor.status != InstructorStatus.AVAILABLE.value:
        raise ConflictError(
            f"Instructor '{instructor.full_name}' is currently {instructor.status} and cannot be assigned."
        )
    allowed_quals = {preferred_vehicle, VehicleQualification.BOTH.value}
    if instructor.vehicle_qualification not in allowed_quals:
        raise ConflictError(
            f"Instructor '{instructor.full_name}' is qualified for {instructor.vehicle_qualification}, "
            f"not {preferred_vehicle}."
        )
    return instructor


def _validate_vehicle_assignment(
    db: Session,
    vehicle_id: UUID,
    preferred_vehicle: str,
) -> Vehicle:
    vehicle = db.get(Vehicle, vehicle_id)
    if vehicle is None:
        raise NotFoundError("Assigned vehicle not found.")
    if vehicle.status != VehicleStatus.AVAILABLE.value:
        raise ConflictError(
            f"Vehicle '{vehicle.name}' ({vehicle.registration_number}) is currently {vehicle.status} "
            "and cannot be assigned."
        )
    if vehicle.vehicle_type != preferred_vehicle:
        raise ConflictError(
            f"Vehicle '{vehicle.name}' is a {vehicle.vehicle_type}, which does not match "
            f"the learner's preference ({preferred_vehicle})."
        )
    return vehicle


def create_learner(db: Session, payload: LearnerCreate) -> Learner:
    """Register a new learner directly (without an enquiry link)."""
    if payload.assigned_instructor_id is not None:
        _validate_instructor_assignment(
            db, payload.assigned_instructor_id, payload.preferred_vehicle.value
        )
    if payload.assigned_vehicle_id is not None:
        _validate_vehicle_assignment(
            db, payload.assigned_vehicle_id, payload.preferred_vehicle.value
        )

    learner = Learner(
        enquiry_id=None,
        assigned_instructor_id=payload.assigned_instructor_id,
        assigned_vehicle_id=payload.assigned_vehicle_id,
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
    return get_learner_or_404(db, learner.id)


def get_learner_or_404(db: Session, learner_id: UUID) -> Learner:
    """Retrieve a learner by UUID including enquiry and assigned resources."""
    stmt = (
        select(Learner)
        .options(*_learner_load_options())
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
        .options(*_learner_load_options())
        .order_by(Learner.created_at.desc(), Learner.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    if conditions:
        items_stmt = items_stmt.where(*conditions)

    items = list(db.scalars(items_stmt).all())
    return items, total


def update_learner(db: Session, learner_id: UUID, payload: LearnerUpdate) -> Learner:
    """Apply partial updates to a learner profile or instructor/vehicle assignments."""
    learner = get_learner_or_404(db, learner_id)
    updates = payload.model_dump(exclude_unset=True)

    for field in ("full_name", "phone", "preferred_vehicle", "has_learner_licence"):
        if field in updates and updates[field] is None:
            raise ConflictError(f"Field '{field}' cannot be null.")

    target_vehicle_type = (
        updates["preferred_vehicle"].value
        if "preferred_vehicle" in updates and hasattr(updates["preferred_vehicle"], "value")
        else updates.get("preferred_vehicle", learner.preferred_vehicle)
    )

    if "assigned_instructor_id" in updates and updates["assigned_instructor_id"] is not None:
        _validate_instructor_assignment(
            db, updates["assigned_instructor_id"], target_vehicle_type
        )
    if "assigned_vehicle_id" in updates and updates["assigned_vehicle_id"] is not None:
        _validate_vehicle_assignment(
            db, updates["assigned_vehicle_id"], target_vehicle_type
        )

    for field, value in updates.items():
        if field in ("preferred_vehicle", "preferred_instructor_gender") and value is not None:
            setattr(learner, field, value.value if hasattr(value, "value") else value)
        elif field == "email" and value is not None:
            setattr(learner, field, str(value))
        else:
            setattr(learner, field, value)

    db.commit()
    return get_learner_or_404(db, learner_id)


def get_learner_recommendations(
    db: Session, learner_id: UUID
) -> LearnerRecommendationsResponse:
    """Recommend available instructors & vehicles tailored to the learner's preferences."""
    learner = get_learner_or_404(db, learner_id)

    qual_targets = [learner.preferred_vehicle, VehicleQualification.BOTH.value]
    candidate_instructors = list(
        db.scalars(
            select(Instructor)
            .where(
                Instructor.status == InstructorStatus.AVAILABLE.value,
                Instructor.vehicle_qualification.in_(qual_targets),
            )
            .order_by(Instructor.full_name)
        ).all()
    )

    recommended_instructors: list[RecommendedInstructor] = []
    for ins in candidate_instructors:
        pref_gender = learner.preferred_instructor_gender
        matches_gender = (
            pref_gender is None
            or pref_gender == "ANY"
            or ins.gender == pref_gender
        )
        matches_shift = (
            learner.preferred_time is None
            or (ins.shift_start <= learner.preferred_time < ins.shift_end)
        )
        recommended_instructors.append(
            RecommendedInstructor(
                id=ins.id,
                full_name=ins.full_name,
                phone=ins.phone,
                gender=ins.gender,
                vehicle_qualification=ins.vehicle_qualification,
                shift_start=ins.shift_start,
                shift_end=ins.shift_end,
                status=ins.status,
                matches_gender=matches_gender,
                matches_shift=matches_shift,
                is_perfect_match=matches_gender and matches_shift,
            )
        )

    # Best matches first
    recommended_instructors.sort(
        key=lambda item: (
            not item.is_perfect_match,
            not item.matches_shift,
            not item.matches_gender,
            item.full_name,
        )
    )

    candidate_vehicles = list(
        db.scalars(
            select(Vehicle)
            .where(
                Vehicle.status == VehicleStatus.AVAILABLE.value,
                Vehicle.vehicle_type == learner.preferred_vehicle,
            )
            .order_by(Vehicle.is_dual_control.desc(), Vehicle.name)
        ).all()
    )

    return LearnerRecommendationsResponse(
        learner_id=learner.id,
        instructors=recommended_instructors,
        vehicles=[AssignedVehicleSummary.model_validate(v) for v in candidate_vehicles],
    )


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

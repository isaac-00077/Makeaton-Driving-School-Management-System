from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.core.constants import VehicleType
from backend.app.core.exceptions import ConflictError, NotFoundError
from backend.app.modules.courses.models import Course, PricingType
from backend.app.modules.courses.schemas import CourseCreate, CourseUpdate


def create_course(db: Session, payload: CourseCreate) -> Course:
    """Create a new course configuration."""
    existing = db.scalar(select(Course.id).where(Course.code == payload.code))
    if existing is not None:
        raise ConflictError(f"A course with code '{payload.code}' already exists.")

    course = Course(
        code=payload.code,
        name=payload.name,
        description=payload.description,
        vehicle_type=payload.vehicle_type.value,
        pricing_type=payload.pricing_type.value,
        price=payload.price,
        total_lessons=payload.total_lessons,
        duration_minutes=payload.duration_minutes,
        includes_pickup=payload.includes_pickup,
        includes_theory=payload.includes_theory,
        simulator_sessions=payload.simulator_sessions,
        includes_licence_service=payload.includes_licence_service,
        includes_rto_booking=payload.includes_rto_booking,
        includes_test_vehicle=payload.includes_test_vehicle,
        requires_driving_licence=payload.requires_driving_licence,
        extra_lesson_price=payload.extra_lesson_price,
        is_active=payload.is_active,
    )
    db.add(course)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(f"A course with code '{payload.code}' already exists.") from exc
    db.refresh(course)
    return course


def get_course_or_404(db: Session, course_id: UUID) -> Course:
    """Retrieve a course by UUID or raise 404."""
    course = db.get(Course, course_id)
    if course is None:
        raise NotFoundError("Course not found.")
    return course


def list_courses(
    db: Session,
    *,
    search: str | None = None,
    vehicle_type: VehicleType | None = None,
    pricing_type: PricingType | None = None,
    is_active: bool | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Course], int]:
    """List courses with search, filtering, and pagination."""
    conditions = []

    if search and search.strip():
        term = f"%{search.strip()}%"
        conditions.append(
            or_(
                Course.name.ilike(term),
                Course.code.ilike(term),
                Course.description.ilike(term),
            )
        )

    if vehicle_type is not None:
        conditions.append(Course.vehicle_type == vehicle_type.value)

    if pricing_type is not None:
        conditions.append(Course.pricing_type == pricing_type.value)

    if is_active is not None:
        conditions.append(Course.is_active == is_active)

    count_stmt = select(func.count(Course.id))
    if conditions:
        count_stmt = count_stmt.where(*conditions)
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        select(Course)
        .order_by(Course.is_active.desc(), Course.price.asc(), Course.name.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    if conditions:
        items_stmt = items_stmt.where(*conditions)

    items = list(db.scalars(items_stmt).all())
    return items, total


def update_course(db: Session, course_id: UUID, payload: CourseUpdate) -> Course:
    """Update course configuration without altering existing enrollment snapshots."""
    course = get_course_or_404(db, course_id)
    updates = payload.model_dump(exclude_unset=True)

    non_nullable = (
        "name",
        "vehicle_type",
        "pricing_type",
        "price",
        "duration_minutes",
        "includes_pickup",
        "includes_theory",
        "simulator_sessions",
        "includes_licence_service",
        "includes_rto_booking",
        "includes_test_vehicle",
        "requires_driving_licence",
    )
    for field in non_nullable:
        if field in updates and updates[field] is None:
            raise ConflictError(f"Field '{field}' cannot be null.")

    effective_pricing = (
        updates["pricing_type"].value
        if "pricing_type" in updates and hasattr(updates["pricing_type"], "value")
        else updates.get("pricing_type", course.pricing_type)
    )
    effective_lessons = updates.get("total_lessons", course.total_lessons)
    if effective_pricing == PricingType.PACKAGE.value and (
        effective_lessons is None or effective_lessons <= 0
    ):
        raise ConflictError("PACKAGE courses require a positive total_lessons count.")

    for field, value in updates.items():
        if field in ("vehicle_type", "pricing_type") and value is not None:
            setattr(course, field, value.value if hasattr(value, "value") else value)
        else:
            setattr(course, field, value)

    db.commit()
    db.refresh(course)
    return course


def activate_course(db: Session, course_id: UUID) -> Course:
    """Activate a course so it can accept new enrollments."""
    course = get_course_or_404(db, course_id)
    if course.is_active:
        return course
    course.is_active = True
    db.commit()
    db.refresh(course)
    return course


def deactivate_course(db: Session, course_id: UUID) -> Course:
    """Deactivate a course without deleting historical enrollments."""
    course = get_course_or_404(db, course_id)
    if not course.is_active:
        return course
    course.is_active = False
    db.commit()
    db.refresh(course)
    return course

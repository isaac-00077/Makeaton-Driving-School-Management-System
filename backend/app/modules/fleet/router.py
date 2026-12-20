from datetime import date, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.dependencies import get_current_user, require_admin
from backend.app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from backend.app.database import get_db, utc_now
from backend.app.modules.auth.models import User
from backend.app.modules.fleet.models import (
    ExpenseCategory,
    MaintenanceStatus,
    MaintenanceType,
    OperatingExpense,
    TrafficFine,
    VehicleDocument,
    VehicleMaintenance,
)
from backend.app.modules.fleet.schemas import (
    ExpenseCreate,
    ExpenseResponse,
    MaintenanceCreate,
    MaintenanceResponse,
    MaintenanceUpdate,
    TrafficFineCreate,
    TrafficFineResponse,
    VehicleDocCreate,
    VehicleDocResponse,
)
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.learners.models import Learner
from backend.app.modules.scheduling.models import Lesson
from backend.app.modules.vehicles.models import Vehicle, VehicleStatus

router = APIRouter(prefix="/fleet", tags=["Fleet Maintenance & Expenses"])
DB = Annotated[Session, Depends(get_db)]
Admin = Annotated[User, Depends(require_admin)]
CurrentUser = Annotated[User, Depends(get_current_user)]


def _veh_label(db: Session, vehicle_id: UUID | None) -> str | None:
    if vehicle_id is None:
        return None
    v = db.get(Vehicle, vehicle_id)
    return f"{v.name} ({v.registration_number})" if v else None


def _sync_maintenance_expense(db: Session, m: VehicleMaintenance, user_id: UUID | None) -> None:
    """Ensure maintenance cost appears ONCE in operating_expenses (never double-counted)."""
    existing = db.scalar(select(OperatingExpense).where(OperatingExpense.maintenance_id == m.id))
    if m.cost <= 0:
        return
    cat = ExpenseCategory.REPAIR.value if m.maintenance_type in ("REPAIR", "BREAKDOWN") else ExpenseCategory.MAINTENANCE.value
    if existing is None:
        db.add(
            OperatingExpense(
                vehicle_id=m.vehicle_id,
                maintenance_id=m.id,
                category=cat,
                expense_date=m.service_date,
                amount=m.cost,
                odometer_reading=m.odometer_reading,
                notes=f"{m.maintenance_type}: {m.description or m.service_provider or ''}".strip(),
                recorded_by_user_id=user_id,
            )
        )
    else:
        existing.amount = m.cost
        existing.expense_date = m.service_date
        existing.category = cat


@router.get("/maintenance", response_model=list[MaintenanceResponse])
def list_maintenance(
    db: DB,
    _: Admin,
    vehicle_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
) -> list[MaintenanceResponse]:
    stmt = select(VehicleMaintenance).order_by(VehicleMaintenance.service_date.desc(), VehicleMaintenance.created_at.desc())
    if vehicle_id:
        stmt = stmt.where(VehicleMaintenance.vehicle_id == vehicle_id)
    if status_filter:
        stmt = stmt.where(VehicleMaintenance.status == status_filter)
    rows = db.scalars(stmt).all()
    out = []
    for m in rows:
        resp = MaintenanceResponse.model_validate(m)
        resp.vehicle_label = _veh_label(db, m.vehicle_id)
        out.append(resp)
    return out


@router.post("/maintenance", response_model=MaintenanceResponse, status_code=status.HTTP_201_CREATED)
def create_maintenance(payload: MaintenanceCreate, db: DB, admin: Admin) -> MaintenanceResponse:
    v = db.get(Vehicle, payload.vehicle_id)
    if v is None:
        raise NotFoundError("Vehicle not found.")
    if payload.odometer_reading is not None and payload.odometer_reading < v.odometer:
        raise ConflictError(
            f"Odometer reading ({payload.odometer_reading}) cannot be less than current reading ({v.odometer})."
        )
    if payload.odometer_reading is not None and payload.odometer_reading > v.odometer:
        v.odometer = payload.odometer_reading

    if payload.mark_vehicle_unavailable or payload.maintenance_type == MaintenanceType.BREAKDOWN:
        v.status = (
            VehicleStatus.BREAKDOWN.value
            if payload.maintenance_type == MaintenanceType.BREAKDOWN
            else VehicleStatus.MAINTENANCE.value
        )

    m = VehicleMaintenance(
        vehicle_id=payload.vehicle_id,
        maintenance_type=payload.maintenance_type.value,
        status=payload.status.value,
        service_date=payload.service_date,
        odometer_reading=payload.odometer_reading,
        cost=payload.cost,
        service_provider=payload.service_provider,
        next_service_date=payload.next_service_date,
        next_service_odometer=payload.next_service_odometer,
        description=payload.description,
        recorded_by_user_id=admin.id,
    )
    db.add(m)
    db.flush()
    _sync_maintenance_expense(db, m, admin.id)
    db.commit()
    db.refresh(m)
    resp = MaintenanceResponse.model_validate(m)
    resp.vehicle_label = _veh_label(db, m.vehicle_id)
    return resp


@router.patch("/maintenance/{maintenance_id}", response_model=MaintenanceResponse)
def update_maintenance(maintenance_id: UUID, payload: MaintenanceUpdate, db: DB, admin: Admin) -> MaintenanceResponse:
    m = db.get(VehicleMaintenance, maintenance_id)
    if m is None:
        raise NotFoundError("Maintenance record not found.")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(m, field, val.value if hasattr(val, "value") else val)
    if m.status == MaintenanceStatus.COMPLETED.value:
        v = db.get(Vehicle, m.vehicle_id)
        if v and v.status in (VehicleStatus.MAINTENANCE.value, VehicleStatus.BREAKDOWN.value):
            v.status = VehicleStatus.AVAILABLE.value
    _sync_maintenance_expense(db, m, admin.id)
    db.commit()
    db.refresh(m)
    resp = MaintenanceResponse.model_validate(m)
    resp.vehicle_label = _veh_label(db, m.vehicle_id)
    return resp


@router.post("/report-issue", response_model=MaintenanceResponse, status_code=status.HTTP_201_CREATED)
def report_vehicle_issue(payload: MaintenanceCreate, db: DB, user: CurrentUser) -> MaintenanceResponse:
    """Allow an instructor or admin to report a vehicle issue/breakdown."""
    if user.role not in ("ADMIN", "INSTRUCTOR"):
        raise ForbiddenError("Only instructors or administrators can report vehicle issues.")
    payload.maintenance_type = MaintenanceType.BREAKDOWN
    payload.status = MaintenanceStatus.IN_PROGRESS
    payload.mark_vehicle_unavailable = True
    v = db.get(Vehicle, payload.vehicle_id)
    if v is None:
        raise NotFoundError("Vehicle not found.")
    v.status = VehicleStatus.BREAKDOWN.value
    m = VehicleMaintenance(
        vehicle_id=payload.vehicle_id,
        maintenance_type=MaintenanceType.BREAKDOWN.value,
        status=MaintenanceStatus.IN_PROGRESS.value,
        service_date=payload.service_date,
        odometer_reading=payload.odometer_reading,
        cost=payload.cost,
        description=payload.description or "Reported by instructor",
        recorded_by_user_id=user.id,
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    resp = MaintenanceResponse.model_validate(m)
    resp.vehicle_label = _veh_label(db, m.vehicle_id)
    return resp


@router.get("/vehicles/{vehicle_id}/impacted-lessons")
def get_impacted_lessons(vehicle_id: UUID, db: DB, _: Admin) -> dict:
    v = db.get(Vehicle, vehicle_id)
    if v is None:
        raise NotFoundError("Vehicle not found.")
    now = utc_now()
    lessons = list(
        db.scalars(
            select(Lesson).where(
                Lesson.vehicle_id == vehicle_id,
                Lesson.status == "SCHEDULED",
                Lesson.start_time >= now,
            ).order_by(Lesson.start_time)
        ).all()
    )
    replacements = list(
        db.scalars(
            select(Vehicle).where(
                Vehicle.id != vehicle_id,
                Vehicle.vehicle_type == v.vehicle_type,
                Vehicle.status == VehicleStatus.AVAILABLE.value,
            )
        ).all()
    )
    return {
        "vehicle_id": str(v.id),
        "vehicle_status": v.status,
        "impacted_lessons": [
            {
                "lesson_id": str(l.id),
                "learner_name": (db.get(Learner, l.learner_id).full_name if db.get(Learner, l.learner_id) else None),
                "instructor_name": (db.get(Instructor, l.instructor_id).full_name if db.get(Instructor, l.instructor_id) else None),
                "start_time": l.start_time.isoformat(),
                "end_time": l.end_time.isoformat(),
            }
            for l in lessons
        ],
        "replacement_candidates": [
            {"id": str(r.id), "name": r.name, "registration_number": r.registration_number, "is_dual_control": r.is_dual_control}
            for r in replacements
        ],
    }


@router.get("/documents", response_model=list[VehicleDocResponse])
def list_vehicle_docs(
    db: DB,
    _: Admin,
    vehicle_id: UUID | None = Query(default=None),
    expiring_within_days: int | None = Query(default=None, ge=1, le=365),
) -> list[VehicleDocResponse]:
    stmt = select(VehicleDocument).order_by(VehicleDocument.expiry_date.asc().nulls_last())
    if vehicle_id:
        stmt = stmt.where(VehicleDocument.vehicle_id == vehicle_id)
    if expiring_within_days:
        cutoff = date.today() + timedelta(days=expiring_within_days)
        stmt = stmt.where(VehicleDocument.expiry_date.is_not(None), VehicleDocument.expiry_date <= cutoff)
    out = []
    for d in db.scalars(stmt).all():
        resp = VehicleDocResponse.model_validate(d)
        resp.vehicle_label = _veh_label(db, d.vehicle_id)
        out.append(resp)
    return out


@router.post("/documents", response_model=VehicleDocResponse, status_code=status.HTTP_201_CREATED)
def create_vehicle_doc(payload: VehicleDocCreate, db: DB, _: Admin) -> VehicleDocResponse:
    if db.get(Vehicle, payload.vehicle_id) is None:
        raise NotFoundError("Vehicle not found.")
    doc = VehicleDocument(
        vehicle_id=payload.vehicle_id,
        document_type=payload.document_type.value,
        document_number=payload.document_number.strip(),
        issue_date=payload.issue_date,
        expiry_date=payload.expiry_date,
        verification_status=payload.verification_status,
        notes=payload.notes,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    resp = VehicleDocResponse.model_validate(doc)
    resp.vehicle_label = _veh_label(db, doc.vehicle_id)
    return resp


@router.get("/expenses", response_model=list[ExpenseResponse])
def list_expenses(
    db: DB,
    _: Admin,
    vehicle_id: UUID | None = Query(default=None),
    category: str | None = Query(default=None),
) -> list[ExpenseResponse]:
    stmt = select(OperatingExpense).order_by(OperatingExpense.expense_date.desc(), OperatingExpense.created_at.desc())
    if vehicle_id:
        stmt = stmt.where(OperatingExpense.vehicle_id == vehicle_id)
    if category:
        stmt = stmt.where(OperatingExpense.category == category)
    out = []
    for e in db.scalars(stmt).all():
        resp = ExpenseResponse.model_validate(e)
        resp.vehicle_label = _veh_label(db, e.vehicle_id)
        out.append(resp)
    return out


@router.post("/expenses", response_model=ExpenseResponse, status_code=status.HTTP_201_CREATED)
def create_expense(payload: ExpenseCreate, db: DB, admin: Admin) -> ExpenseResponse:
    if payload.vehicle_id is not None:
        v = db.get(Vehicle, payload.vehicle_id)
        if v is None:
            raise NotFoundError("Vehicle not found.")
        if payload.odometer_reading is not None:
            if payload.odometer_reading < v.odometer:
                raise ConflictError(
                    f"Odometer reading ({payload.odometer_reading}) cannot be less than current reading ({v.odometer})."
                )
            v.odometer = payload.odometer_reading
    exp = OperatingExpense(
        vehicle_id=payload.vehicle_id,
        category=payload.category.value,
        expense_date=payload.expense_date,
        amount=payload.amount,
        fuel_type=payload.fuel_type,
        quantity=payload.quantity,
        unit_price=payload.unit_price,
        odometer_reading=payload.odometer_reading,
        receipt_reference=payload.receipt_reference,
        notes=payload.notes,
        recorded_by_user_id=admin.id,
    )
    db.add(exp)
    db.commit()
    db.refresh(exp)
    resp = ExpenseResponse.model_validate(exp)
    resp.vehicle_label = _veh_label(db, exp.vehicle_id)
    return resp


@router.get("/fines", response_model=list[TrafficFineResponse])
def list_fines(db: DB, _: Admin) -> list[TrafficFineResponse]:
    fines = db.scalars(select(TrafficFine).order_by(TrafficFine.violation_time.desc())).all()
    out = []
    for f in fines:
        resp = TrafficFineResponse.model_validate(f)
        resp.vehicle_label = _veh_label(db, f.vehicle_id)
        matches = db.scalars(
            select(Lesson).where(
                Lesson.vehicle_id == f.vehicle_id,
                Lesson.start_time <= f.violation_time,
                Lesson.end_time >= f.violation_time,
            )
        ).all()
        resp.candidate_lessons = [
            {
                "lesson_id": str(l.id),
                "learner_name": (db.get(Learner, l.learner_id).full_name if db.get(Learner, l.learner_id) else None),
                "instructor_name": (db.get(Instructor, l.instructor_id).full_name if db.get(Instructor, l.instructor_id) else None),
                "start_time": l.start_time.isoformat(),
                "end_time": l.end_time.isoformat(),
            }
            for l in matches
        ]
        out.append(resp)
    return out


@router.post("/fines", response_model=TrafficFineResponse, status_code=status.HTTP_201_CREATED)
def create_fine(payload: TrafficFineCreate, db: DB, _: Admin) -> TrafficFineResponse:
    if db.get(Vehicle, payload.vehicle_id) is None:
        raise NotFoundError("Vehicle not found.")
    if db.scalar(select(TrafficFine.id).where(TrafficFine.fine_reference == payload.fine_reference.strip())) is not None:
        raise ConflictError("A traffic fine with this reference already exists.")
    f = TrafficFine(
        vehicle_id=payload.vehicle_id,
        violation_time=payload.violation_time,
        fine_reference=payload.fine_reference.strip(),
        amount=payload.amount,
        description=payload.description,
        payment_status=payload.payment_status.value,
        notes=payload.notes,
    )
    db.add(f)
    db.commit()
    db.refresh(f)
    resp = TrafficFineResponse.model_validate(f)
    resp.vehicle_label = _veh_label(db, f.vehicle_id)
    return resp

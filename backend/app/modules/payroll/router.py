from datetime import date, datetime, time, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.core.constants import UserRole
from backend.app.core.dependencies import get_current_user, require_admin
from backend.app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from backend.app.database import get_db, utc_now
from backend.app.modules.auth.models import User
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.payroll.models import InstructorPayroll, PayrollItem, PayrollStatus
from backend.app.modules.scheduling.models import Lesson

router = APIRouter(prefix="/payroll", tags=["Instructor Payroll"])
DB = Annotated[Session, Depends(get_db)]
Admin = Annotated[User, Depends(require_admin)]
CurrentUser = Annotated[User, Depends(get_current_user)]

TWO = Decimal("0.01")


def _q2(val: Decimal) -> Decimal:
    return val.quantize(TWO, rounding=ROUND_HALF_UP)


class PayrollGenerateRequest(BaseModel):
    instructor_id: UUID
    period_start: date
    period_end: date
    adjustments: Decimal = Field(default=Decimal("0.00"), max_digits=12, decimal_places=2)
    notes: str | None = Field(default=None, max_length=1000)


class PayrollPayRequest(BaseModel):
    payment_date: date | None = None
    payment_reference: str | None = Field(default=None, max_length=100)


class PayrollResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    instructor_id: UUID
    instructor_name: str | None = None
    period_start: date
    period_end: date
    completed_lessons_count: int
    total_hours: Decimal
    hourly_rate_snapshot: Decimal
    gross_earnings: Decimal
    adjustments: Decimal
    final_payable: Decimal
    status: PayrollStatus
    payment_date: date | None = None
    payment_reference: str | None = None
    notes: str | None = None
    created_at: datetime


def _serialize(db: Session, p: InstructorPayroll) -> PayrollResponse:
    inst = db.get(Instructor, p.instructor_id)
    resp = PayrollResponse.model_validate(p)
    resp.instructor_name = inst.full_name if inst else None
    return resp


@router.get("", response_model=list[PayrollResponse])
def list_payrolls(
    db: DB,
    user: CurrentUser,
    instructor_id: UUID | None = Query(default=None),
) -> list[PayrollResponse]:
    stmt = select(InstructorPayroll).order_by(InstructorPayroll.period_end.desc(), InstructorPayroll.created_at.desc())
    if user.role == UserRole.INSTRUCTOR.value:
        stmt = stmt.where(InstructorPayroll.instructor_id == user.instructor_id)
    elif user.role != UserRole.ADMIN.value:
        raise ForbiddenError("Not authorized to view payroll records.")
    elif instructor_id:
        stmt = stmt.where(InstructorPayroll.instructor_id == instructor_id)
    return [_serialize(db, p) for p in db.scalars(stmt).all()]


@router.post("/generate", response_model=PayrollResponse, status_code=status.HTTP_201_CREATED)
def generate_payroll(payload: PayrollGenerateRequest, db: DB, _: Admin) -> PayrollResponse:
    inst = db.get(Instructor, payload.instructor_id)
    if inst is None:
        raise NotFoundError("Instructor not found.")
    if payload.period_start > payload.period_end:
        raise ConflictError("period_start must be on or before period_end.")

    start_dt = datetime.combine(payload.period_start, time.min, tzinfo=timezone.utc)
    end_dt = datetime.combine(payload.period_end, time.max, tzinfo=timezone.utc)

    already_paid_ids = set(db.scalars(select(PayrollItem.lesson_id)).all())
    lessons = [
        l for l in db.scalars(
            select(Lesson).where(
                Lesson.instructor_id == inst.id,
                Lesson.status == "COMPLETED",
                Lesson.start_time >= start_dt,
                Lesson.start_time <= end_dt,
            )
        ).all()
        if l.id not in already_paid_ids
    ]
    if not lessons:
        raise ConflictError("No uncompensated completed lessons found for this instructor and period.")

    rate = _q2(inst.hourly_rate)
    total_minutes = 0
    items: list[PayrollItem] = []
    for l in lessons:
        mins = l.actual_duration_minutes or int((l.end_time - l.start_time).total_seconds() // 60)
        mins = max(0, mins)
        total_minutes += mins
        lesson_amount = _q2((Decimal(mins) / Decimal("60")) * rate)
        items.append(
            PayrollItem(
                lesson_id=l.id,
                duration_minutes=mins,
                amount=lesson_amount,
                recorded_at=utc_now(),
            )
        )

    total_hours = _q2(Decimal(total_minutes) / Decimal("60"))
    gross = _q2(sum((i.amount for i in items), Decimal("0.00")))
    final = _q2(max(Decimal("0.00"), gross + payload.adjustments))

    payroll = InstructorPayroll(
        instructor_id=inst.id,
        period_start=payload.period_start,
        period_end=payload.period_end,
        completed_lessons_count=len(lessons),
        total_hours=total_hours,
        hourly_rate_snapshot=rate,
        gross_earnings=gross,
        adjustments=_q2(payload.adjustments),
        final_payable=final,
        status=PayrollStatus.DRAFT.value,
        notes=payload.notes,
        items=items,
    )
    db.add(payroll)
    db.commit()
    db.refresh(payroll)
    return _serialize(db, payroll)


@router.post("/{payroll_id}/approve", response_model=PayrollResponse)
def approve_payroll(payroll_id: UUID, db: DB, admin: Admin) -> PayrollResponse:
    p = db.get(InstructorPayroll, payroll_id)
    if p is None:
        raise NotFoundError("Payroll record not found.")
    if p.status != PayrollStatus.DRAFT.value:
        raise ConflictError("Only DRAFT payroll records can be approved.")
    p.status = PayrollStatus.APPROVED.value
    p.approved_by_user_id = admin.id
    db.commit()
    db.refresh(p)
    return _serialize(db, p)


@router.post("/{payroll_id}/pay", response_model=PayrollResponse)
def mark_payroll_paid(payroll_id: UUID, payload: PayrollPayRequest, db: DB, _: Admin) -> PayrollResponse:
    p = db.get(InstructorPayroll, payroll_id)
    if p is None:
        raise NotFoundError("Payroll record not found.")
    if p.status != PayrollStatus.APPROVED.value:
        raise ConflictError("Payroll must be APPROVED before marking as PAID.")
    p.status = PayrollStatus.PAID.value
    p.payment_date = payload.payment_date or date.today()
    p.payment_reference = payload.payment_reference
    db.commit()
    db.refresh(p)
    return _serialize(db, p)

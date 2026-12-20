"""SQL-aggregated analytics & formula-safe CSV exports (ADMIN only)."""
import csv
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from io import StringIO
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.dependencies import require_admin
from backend.app.core.exceptions import BadRequestError
from backend.app.database import get_db
from backend.app.modules.auth.models import User
from backend.app.modules.courses.models import Course
from backend.app.modules.documents.models import LearnerDocument
from backend.app.modules.enquiries.models import Enquiry
from backend.app.modules.enrollments.models import Enrollment
from backend.app.modules.fleet.models import OperatingExpense, TrafficFine, VehicleDocument, VehicleMaintenance
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.learners.models import Learner
from backend.app.modules.licences.models import DrivingTestAttempt, GovernmentFeeRecord, LearnerLicence, LicenceApplication, PermanentLicence
from backend.app.modules.payments.models import Invoice, Payment, PaymentStatus, Refund, RefundStatus
from backend.app.modules.payroll.models import InstructorPayroll
from backend.app.modules.progress.models import LearnerReadiness, LessonSkillRating, Skill
from backend.app.modules.scheduling.models import Lesson
from backend.app.modules.theory.models import MockTestAttempt
from backend.app.modules.vehicles.models import Vehicle

router = APIRouter(prefix="/analytics", tags=["Reports & Analytics"])
DB = Annotated[Session, Depends(get_db)]
Admin = Annotated[User, Depends(require_admin)]


def _date_bounds(date_from: date | None, date_to: date | None) -> tuple[date, date]:
    end = date_to or date.today()
    start = date_from or (end - timedelta(days=30))
    if start > end:
        raise BadRequestError("date_from cannot be after date_to.")
    return start, end


def _csv_safe(value: object) -> str:
    """Escape spreadsheet formula injection characters (=, +, -, @, tab, CR)."""
    s = "" if value is None else str(value)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{s}"
    return s


@router.get("/overview")
def analytics_overview(
    db: DB,
    _: Admin,
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    include_test_mode: bool = Query(default=True),
) -> dict:
    start, end = _date_bounds(date_from, date_to)
    start_dt = datetime.combine(start, time.min, tzinfo=timezone.utc)
    end_dt = datetime.combine(end, time.max, tzinfo=timezone.utc)

    # Financial (strictly separate real/manual vs test-mode vs govt fees)
    captured_statuses = [PaymentStatus.CAPTURED.value, PaymentStatus.PARTIALLY_REFUNDED.value, PaymentStatus.REFUNDED.value]
    manual_collected = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.status.in_(captured_statuses),
                Payment.is_test_mode == False,
                Payment.payment_date >= start,
                Payment.payment_date <= end,
            )
        )
        or 0
    )
    test_collected = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.status.in_(captured_statuses),
                Payment.is_test_mode == True,
                Payment.payment_date >= start,
                Payment.payment_date <= end,
            )
        )
        or 0
    )
    total_refunds = Decimal(
        db.scalar(select(func.coalesce(func.sum(Refund.amount), 0)).where(Refund.status == RefundStatus.PROCESSED.value)) or 0
    )
    total_invoiced = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Invoice.total_amount), 0)).where(
                Invoice.status != "CANCELLED",
                Invoice.issue_date >= start,
                Invoice.issue_date <= end,
            )
        )
        or 0
    )
    # Fallback enrolled value when no formal invoice created yet
    enrolled_value = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Enrollment.agreed_price), 0)).where(Enrollment.status != "CANCELLED")
        )
        or 0
    )
    all_captured = Decimal(
        db.scalar(select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.status.in_(captured_statuses))) or 0
    )
    outstanding_balance = max(Decimal("0.00"), enrolled_value - (all_captured - total_refunds))
    govt_fees = Decimal(db.scalar(select(func.coalesce(func.sum(GovernmentFeeRecord.amount), 0))) or 0)
    total_expenses = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(OperatingExpense.amount), 0)).where(
                OperatingExpense.expense_date >= start,
                OperatingExpense.expense_date <= end,
            )
        )
        or 0
    )
    paid_payroll = Decimal(
        db.scalar(select(func.coalesce(func.sum(InstructorPayroll.final_payable), 0)).where(InstructorPayroll.status == "PAID")) or 0
    )

    # Enquiry conversion cohort
    enq_total = int(db.scalar(select(func.count(Enquiry.id)).where(Enquiry.created_at >= start_dt, Enquiry.created_at <= end_dt)) or 0)
    enq_converted = int(
        db.scalar(select(func.count(Enquiry.id)).where(Enquiry.created_at >= start_dt, Enquiry.created_at <= end_dt, Enquiry.status == "CONVERTED")) or 0
    )
    conv_rate = round((enq_converted / enq_total) * 100.0, 2) if enq_total > 0 else 0.0

    # First-attempt RTO pass rate (only completed first attempts with PASSED/FAILED outcome)
    first_passed = int(
        db.scalar(select(func.count(DrivingTestAttempt.id)).where(DrivingTestAttempt.attempt_number == 1, DrivingTestAttempt.status == "PASSED")) or 0
    )
    first_failed = int(
        db.scalar(select(func.count(DrivingTestAttempt.id)).where(DrivingTestAttempt.attempt_number == 1, DrivingTestAttempt.status == "FAILED")) or 0
    )
    first_denom = first_passed + first_failed
    first_pass_rate = round((first_passed / first_denom) * 100.0, 2) if first_denom > 0 else 0.0

    # Lessons
    lesson_rows = dict(db.execute(select(Lesson.status, func.count(Lesson.id)).group_by(Lesson.status)).all())
    completed_lessons = int(lesson_rows.get("COMPLETED", 0))
    total_lessons = sum(int(v) for v in lesson_rows.values())

    # Revenue by course
    rev_by_course = [
        {"course": r[0], "revenue": float(r[1]), "enrollments": int(r[2])}
        for r in db.execute(
            select(Course.name, func.coalesce(func.sum(Enrollment.agreed_price), 0), func.count(Enrollment.id))
            .join(Enrollment, Enrollment.course_id == Course.id)
            .where(Enrollment.status != "CANCELLED")
            .group_by(Course.name)
        ).all()
    ]

    # Daily payment trends
    trend_filter = [Payment.status.in_(captured_statuses), Payment.payment_date >= start, Payment.payment_date <= end]
    if not include_test_mode:
        trend_filter.append(Payment.is_test_mode == False)
    revenue_trends = [
        {"date": str(r[0]), "amount": float(r[1])}
        for r in db.execute(
            select(Payment.payment_date, func.coalesce(func.sum(Payment.amount), 0))
            .where(*trend_filter)
            .group_by(Payment.payment_date)
            .order_by(Payment.payment_date)
        ).all()
    ]

    # Payment methods
    payment_methods = [
        {"method": r[0], "amount": float(r[1]), "count": int(r[2])}
        for r in db.execute(
            select(Payment.method, func.coalesce(func.sum(Payment.amount), 0), func.count(Payment.id))
            .where(*trend_filter)
            .group_by(Payment.method)
        ).all()
    ]

    # Enquiry sources
    enquiry_sources = [
        {"source": r[0], "count": int(r[1])}
        for r in db.execute(select(Enquiry.source, func.count(Enquiry.id)).group_by(Enquiry.source)).all()
    ]

    # Fleet expenses by vehicle
    fleet_costs = [
        {"vehicle": f"{r[0]} ({r[1]})", "cost": float(r[2])}
        for r in db.execute(
            select(Vehicle.name, Vehicle.registration_number, func.coalesce(func.sum(OperatingExpense.amount), 0))
            .join(OperatingExpense, OperatingExpense.vehicle_id == Vehicle.id)
            .group_by(Vehicle.name, Vehicle.registration_number)
            .order_by(func.sum(OperatingExpense.amount).desc())
            .limit(8)
        ).all()
    ]

    # Instructor completed lessons
    inst_stats = [
        {
            "instructor": r[0],
            "completed_lessons": int(r[1]),
            "scheduled_lessons": int(r[2]),
            "hourly_rate": float(r[3]),
        }
        for r in db.execute(
            select(
                Instructor.full_name,
                func.count(Lesson.id).filter(Lesson.status == "COMPLETED"),
                func.count(Lesson.id).filter(Lesson.status == "SCHEDULED"),
                Instructor.hourly_rate,
            )
            .outerjoin(Lesson, Lesson.instructor_id == Instructor.id)
            .group_by(Instructor.full_name, Instructor.hourly_rate)
            .order_by(Instructor.full_name)
        ).all()
    ]

    # Weakest average skills
    weak_skills = [
        {"skill": r[0], "avg_rating": round(float(r[1]), 2), "samples": int(r[2])}
        for r in db.execute(
            select(Skill.name, func.avg(LessonSkillRating.rating), func.count(LessonSkillRating.id))
            .join(LessonSkillRating, LessonSkillRating.skill_id == Skill.id)
            .group_by(Skill.name)
            .order_by(func.avg(LessonSkillRating.rating).asc())
            .limit(6)
        ).all()
    ]

    return {
        "period": {"date_from": str(start), "date_to": str(end), "include_test_mode": include_test_mode},
        "financial": {
            "total_invoiced": float(total_invoiced),
            "enrolled_value": float(enrolled_value),
            "manual_collected": float(manual_collected),
            "test_mode_collected": float(test_collected),
            "total_refunds": float(total_refunds),
            "outstanding_balance": float(outstanding_balance),
            "government_fees_separate": float(govt_fees),
            "operating_expenses": float(total_expenses),
            "paid_payroll": float(paid_payroll),
            "net_cash_surplus_demo": float((manual_collected + (test_collected if include_test_mode else Decimal("0.00"))) - total_refunds - total_expenses - paid_payroll),
        },
        "enquiries": {
            "total": enq_total,
            "converted": enq_converted,
            "conversion_rate": conv_rate,
            "by_source": enquiry_sources,
        },
        "lessons": {
            "total": total_lessons,
            "completed": completed_lessons,
            "scheduled": int(lesson_rows.get("SCHEDULED", 0)),
            "cancelled": int(lesson_rows.get("CANCELLED", 0)),
            "cancelled_late": int(lesson_rows.get("CANCELLED_LATE", 0)),
            "no_show": int(lesson_rows.get("NO_SHOW", 0)),
            "completion_rate": round((completed_lessons / total_lessons) * 100.0, 2) if total_lessons > 0 else 0.0,
        },
        "licences": {
            "active_applications": int(db.scalar(select(func.count(LicenceApplication.id)).where(LicenceApplication.status != "CLOSED")) or 0),
            "ll_issued": int(db.scalar(select(func.count(LearnerLicence.id))) or 0),
            "dl_issued": int(db.scalar(select(func.count(PermanentLicence.id))) or 0),
            "first_attempt_passed": first_passed,
            "first_attempt_failed": first_failed,
            "first_attempt_pass_rate": first_pass_rate,
            "pending_docs": int(db.scalar(select(func.count(LearnerDocument.id)).where(LearnerDocument.verification_status == "PENDING", LearnerDocument.is_current == True)) or 0),
        },
        "training": {
            "theory_attempts": int(db.scalar(select(func.count(MockTestAttempt.id))) or 0),
            "theory_passed": int(db.scalar(select(func.count(MockTestAttempt.id)).where(MockTestAttempt.passed == True)) or 0),
            "weak_skills": weak_skills,
        },
        "fleet": {
            "total_vehicles": int(db.scalar(select(func.count(Vehicle.id))) or 0),
            "maintenance_count": int(db.scalar(select(func.count(VehicleMaintenance.id))) or 0),
            "fines_total": float(db.scalar(select(func.coalesce(func.sum(TrafficFine.amount), 0))) or 0),
            "expiring_docs": int(db.scalar(select(func.count(VehicleDocument.id)).where(VehicleDocument.expiry_date.is_not(None), VehicleDocument.expiry_date <= date.today() + timedelta(days=30))) or 0),
            "cost_by_vehicle": fleet_costs,
        },
        "revenue_by_course": rev_by_course,
        "revenue_trends": revenue_trends,
        "payment_methods": payment_methods,
        "instructors": inst_stats,
        "learners": {
            "total": int(db.scalar(select(func.count(Learner.id))) or 0),
            "active": int(db.scalar(select(func.count(Learner.id)).where(Learner.status == "ACTIVE")) or 0),
        },
    }


@router.get("/reports/export")
def export_report_csv(
    db: DB,
    _: Admin,
    report_type: str = Query(..., pattern="^(payments|enrollments|lessons|expenses|payroll)$"),
) -> Response:
    buf = StringIO()
    writer = csv.writer(buf)

    if report_type == "payments":
        writer.writerow(["Payment Ref", "Date", "Amount (INR)", "Method", "Source", "Status", "Test Mode", "External Ref"])
        for p in db.scalars(select(Payment).order_by(Payment.payment_date.desc())).all():
            writer.writerow([_csv_safe(p.payment_ref), p.payment_date, p.amount, p.method, p.source, p.status, p.is_test_mode, _csv_safe(p.razorpay_payment_id or p.external_reference)])
    elif report_type == "enrollments":
        writer.writerow(["Enrollment ID", "Learner", "Course", "Vehicle", "Agreed Fee", "Total Lessons", "Remaining", "Status"])
        for e in db.scalars(select(Enrollment).order_by(Enrollment.created_at.desc())).all():
            l = db.get(Learner, e.learner_id)
            c = db.get(Course, e.course_id)
            writer.writerow([e.id, _csv_safe(l.full_name if l else ""), _csv_safe(c.name if c else ""), e.vehicle_type, e.agreed_price, e.total_lessons, e.remaining_lessons, e.status])
    elif report_type == "lessons":
        writer.writerow(["Lesson ID", "Start UTC", "End UTC", "Status", "Attendance", "Instructor", "Vehicle"])
        for l in db.scalars(select(Lesson).order_by(Lesson.start_time.desc())).all():
            inst = db.get(Instructor, l.instructor_id)
            veh = db.get(Vehicle, l.vehicle_id)
            writer.writerow([l.id, l.start_time.isoformat(), l.end_time.isoformat(), l.status, l.attendance_status, _csv_safe(inst.full_name if inst else ""), _csv_safe(veh.registration_number if veh else "")])
    elif report_type == "expenses":
        writer.writerow(["Date", "Category", "Amount (INR)", "Vehicle", "Reference", "Notes"])
        for e in db.scalars(select(OperatingExpense).order_by(OperatingExpense.expense_date.desc())).all():
            v = db.get(Vehicle, e.vehicle_id) if e.vehicle_id else None
            writer.writerow([e.expense_date, e.category, e.amount, _csv_safe(v.registration_number if v else "General"), _csv_safe(e.receipt_reference), _csv_safe(e.notes)])
    elif report_type == "payroll":
        writer.writerow(["Instructor", "Period Start", "Period End", "Lessons", "Hours", "Rate", "Final Payable", "Status"])
        for p in db.scalars(select(InstructorPayroll).order_by(InstructorPayroll.period_end.desc())).all():
            inst = db.get(Instructor, p.instructor_id)
            writer.writerow([_csv_safe(inst.full_name if inst else ""), p.period_start, p.period_end, p.completed_lessons_count, p.total_hours, p.hourly_rate_snapshot, p.final_payable, p.status])

    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="firstgear-{report_type}-report.csv"'},
    )

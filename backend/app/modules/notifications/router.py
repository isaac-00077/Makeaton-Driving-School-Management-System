from datetime import date, datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.constants import UserRole
from backend.app.core.dependencies import get_current_user, require_admin
from backend.app.core.exceptions import NotFoundError
from backend.app.database import get_db, utc_now
from backend.app.modules.auth.models import User
from backend.app.modules.fleet.models import VehicleDocument, VehicleMaintenance
from backend.app.modules.licences.models import DrivingTestAttempt, DrivingTestStatus, LearnerLicence
from backend.app.modules.notifications.models import Notification
from backend.app.modules.scheduling.models import Lesson

router = APIRouter(prefix="/notifications", tags=["Notifications & Reminders"])
DB = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]
Admin = Annotated[User, Depends(require_admin)]


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    notification_type: str
    title: str
    message: str
    entity_type: str | None = None
    entity_id: str | None = None
    action_route: str | None = None
    created_at: datetime
    read_at: datetime | None = None


def create_notification_once(
    db: Session,
    *,
    recipient_user_id: UUID,
    notification_type: str,
    title: str,
    message: str,
    dedup_key: str,
    entity_type: str | None = None,
    entity_id: str | None = None,
    action_route: str | None = None,
) -> bool:
    """Create a notification idempotently. Returns True if newly inserted."""
    if db.scalar(select(Notification.id).where(Notification.dedup_key == dedup_key)) is not None:
        return False
    db.add(
        Notification(
            recipient_user_id=recipient_user_id,
            notification_type=notification_type,
            title=title,
            message=message,
            dedup_key=dedup_key,
            entity_type=entity_type,
            entity_id=entity_id,
            action_route=action_route,
        )
    )
    return True


@router.get("", response_model=list[NotificationResponse])
def list_my_notifications(
    db: DB,
    user: CurrentUser,
    unread_only: bool = Query(default=False),
) -> list[NotificationResponse]:
    stmt = (
        select(Notification)
        .where(Notification.recipient_user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(100)
    )
    if unread_only:
        stmt = stmt.where(Notification.read_at.is_(None))
    return [NotificationResponse.model_validate(n) for n in db.scalars(stmt).all()]


@router.get("/unread-count")
def unread_count(db: DB, user: CurrentUser) -> dict[str, int]:
    count = int(
        db.scalar(
            select(func.count(Notification.id)).where(
                Notification.recipient_user_id == user.id,
                Notification.read_at.is_(None),
            )
        )
        or 0
    )
    return {"unread": count}


@router.post("/{notification_id}/read", response_model=NotificationResponse)
def mark_read(notification_id: UUID, db: DB, user: CurrentUser) -> NotificationResponse:
    n = db.get(Notification, notification_id)
    if n is None or n.recipient_user_id != user.id:
        raise NotFoundError("Notification not found.")
    if n.read_at is None:
        n.read_at = utc_now()
        db.commit()
        db.refresh(n)
    return NotificationResponse.model_validate(n)


@router.post("/mark-all-read")
def mark_all_read(db: DB, user: CurrentUser) -> dict[str, int]:
    rows = db.scalars(
        select(Notification).where(
            Notification.recipient_user_id == user.id,
            Notification.read_at.is_(None),
        )
    ).all()
    now = utc_now()
    for n in rows:
        n.read_at = now
    db.commit()
    return {"marked_read": len(rows)}


@router.post("/generate-reminders")
def generate_due_reminders(db: DB, _: Admin) -> dict[str, int]:
    """Idempotently generate reminders for upcoming lessons, LL expiries, RTO tests, vehicle docs & maintenance."""
    today = date.today()
    now = utc_now()
    admin_ids = list(db.scalars(select(User.id).where(User.role == UserRole.ADMIN.value, User.is_active == True)).all())
    created = 0

    # 1. Tomorrow's scheduled lessons
    tomorrow_end = now + timedelta(hours=36)
    upcoming_lessons = db.scalars(
        select(Lesson).where(Lesson.status == "SCHEDULED", Lesson.start_time >= now, Lesson.start_time <= tomorrow_end)
    ).all()
    for l in upcoming_lessons:
        learner_user = db.scalar(select(User.id).where(User.learner_id == l.learner_id, User.is_active == True))
        if learner_user and create_notification_once(
            db,
            recipient_user_id=learner_user,
            notification_type="LESSON_REMINDER",
            title="Upcoming Driving Lesson",
            message=f"You have a driving lesson scheduled at {l.start_time.strftime('%Y-%m-%d %H:%M UTC')}.",
            dedup_key=f"lesson-rem-{l.id}-{today}",
            entity_type="lesson",
            entity_id=str(l.id),
            action_route="/portal/learner",
        ):
            created += 1

    # 2. Expiring Learner Licences (30 days)
    exp_lls = db.scalars(
        select(LearnerLicence).where(
            LearnerLicence.expiry_date >= today,
            LearnerLicence.expiry_date <= today + timedelta(days=30),
        )
    ).all()
    for ll in exp_lls:
        for aid in admin_ids:
            if create_notification_once(
                db,
                recipient_user_id=aid,
                notification_type="LL_EXPIRY",
                title="Learner Licence Expiring Soon",
                message=f"LL {ll.licence_number} expires on {ll.expiry_date}.",
                dedup_key=f"ll-exp-{ll.id}-{today}",
                entity_type="licence_application",
                entity_id=str(ll.application_id),
                action_route=f"/licences/{ll.application_id}",
            ):
                created += 1

    # 3. Upcoming RTO tests (next 7 days)
    upcoming_tests = db.scalars(
        select(DrivingTestAttempt).where(
            DrivingTestAttempt.status == DrivingTestStatus.SCHEDULED.value,
            DrivingTestAttempt.appointment_time >= now,
            DrivingTestAttempt.appointment_time <= now + timedelta(days=7),
        )
    ).all()
    for t in upcoming_tests:
        for aid in admin_ids:
            if create_notification_once(
                db,
                recipient_user_id=aid,
                notification_type="RTO_TEST_REMINDER",
                title="Upcoming RTO Driving Test",
                message=f"Driving test at {t.rto_centre} on {t.appointment_time.strftime('%Y-%m-%d')}.",
                dedup_key=f"rto-rem-{t.id}-{today}",
                entity_type="licence_application",
                entity_id=str(t.application_id),
                action_route=f"/licences/{t.application_id}",
            ):
                created += 1

    # 4. Expiring vehicle documents (30 days)
    exp_docs = db.scalars(
        select(VehicleDocument).where(
            VehicleDocument.expiry_date.is_not(None),
            VehicleDocument.expiry_date <= today + timedelta(days=30),
        )
    ).all()
    for d in exp_docs:
        for aid in admin_ids:
            if create_notification_once(
                db,
                recipient_user_id=aid,
                notification_type="VEHICLE_DOC_EXPIRY",
                title=f"Vehicle {d.document_type} Expiring",
                message=f"Document {d.document_number} expires on {d.expiry_date}.",
                dedup_key=f"vdoc-exp-{d.id}-{today}",
                entity_type="vehicle",
                entity_id=str(d.vehicle_id),
                action_route="/fleet",
            ):
                created += 1

    # 5. Overdue/scheduled maintenance
    due_maint = db.scalars(
        select(VehicleMaintenance).where(
            VehicleMaintenance.status.in_(["SCHEDULED", "IN_PROGRESS"]),
            VehicleMaintenance.service_date <= today + timedelta(days=7),
        )
    ).all()
    for m in due_maint:
        for aid in admin_ids:
            if create_notification_once(
                db,
                recipient_user_id=aid,
                notification_type="MAINTENANCE_DUE",
                title="Vehicle Maintenance Due",
                message=f"{m.maintenance_type} service scheduled for {m.service_date}.",
                dedup_key=f"maint-due-{m.id}-{today}",
                entity_type="vehicle",
                entity_id=str(m.vehicle_id),
                action_route="/fleet",
            ):
                created += 1

    db.commit()
    return {"created": created}

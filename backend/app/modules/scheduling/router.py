from datetime import date, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from backend.app.core.dependencies import require_admin
from backend.app.database import get_db, utc_now
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.vehicles.models import Vehicle
from . import service
from .credits import shared_credits, CreditPort
from .models import Lesson
from .schemas import Booking, Cancel, Completion, Move, Notes, Status

router = APIRouter(prefix="/lessons", tags=["Scheduling"], dependencies=[Depends(require_admin)])
DB = Annotated[Session, Depends(get_db)]


def get_port(db: DB):
    return shared_credits(db)


Port = Annotated[CreditPort, Depends(get_port)]


@router.get("/availability")
def availability(db: DB, port: Port, enrollment_id: UUID, date: date,
                 instructor_id: UUID | None = None, vehicle_id: UUID | None = None,
                 lesson_id: UUID | None = None):
    return service.availability(db, port, enrollment_id, date, instructor_id, vehicle_id, lesson_id)


@router.get("/impacted")
def impacted(db: DB, port: Port, instructor_id: UUID | None = None, vehicle_id: UUID | None = None):
    query = (select(Lesson).join(Instructor, Instructor.id == Lesson.instructor_id)
             .join(Vehicle, Vehicle.id == Lesson.vehicle_id)
             .where(Lesson.status == "SCHEDULED", Lesson.start_time >= utc_now(),
                    or_(Instructor.status != "AVAILABLE", Vehicle.status != "AVAILABLE")))
    if instructor_id:
        query = query.where(Lesson.instructor_id == instructor_id)
    if vehicle_id:
        query = query.where(Lesson.vehicle_id == vehicle_id)
    return db.scalars(query.order_by(Lesson.start_time)).all()


@router.get("/stats")
def stats(db: DB, port: Port):
    now = utc_now()
    day = service.day_start(now.astimezone(service.IST).date())
    count = func.count(Lesson.id)
    return dict(db.execute(select(
        count.filter(Lesson.start_time >= day, Lesson.start_time < day + timedelta(days=1)).label("today"),
        count.filter(Lesson.status == "SCHEDULED", Lesson.start_time >= now).label("upcoming"),
        count.filter(Lesson.status == "COMPLETED").label("completed"),
        count.filter(Lesson.status.in_(("CANCELLED", "CANCELLED_LATE"))).label("cancelled")
    )).mappings().one())


@router.get("")
def lessons(db: DB, port: Port, date_from: date | None = None, date_to: date | None = None,
            learner_id: UUID | None = None, enrollment_id: UUID | None = None,
            instructor_id: UUID | None = None, vehicle_id: UUID | None = None,
            upcoming: bool = False, status: Status | None = None, page: int = Query(1, ge=1),
            page_size: int = Query(20, ge=1, le=100)):
    query = select(Lesson)
    if upcoming:
        query = query.where(Lesson.start_time >= utc_now(), Lesson.status == "SCHEDULED")
    if date_from and date_to and date_to < date_from:
        raise HTTPException(422, "End date precedes start date.")
    if date_from:
        query = query.where(Lesson.start_time >= service.day_start(date_from))
    if date_to:
        query = query.where(Lesson.start_time < service.day_start(date_to) + timedelta(days=1))
    for column, value in [(Lesson.learner_id, learner_id), (Lesson.enrollment_id, enrollment_id),
                          (Lesson.instructor_id, instructor_id), (Lesson.vehicle_id, vehicle_id),
                          (Lesson.status, status)]:
        if value is not None:
            query = query.where(column == value)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(query.order_by(Lesson.start_time, Lesson.id)
                      .offset((page-1)*page_size).limit(page_size)).all()
    return dict(items=rows, total=total, page=page, page_size=page_size)


@router.post("", status_code=201)
def book(data: Booking, db: DB, port: Port):
    return service.write(db, port, data)


@router.get("/{id}")
def detail(id: UUID, db: DB, port: Port):
    return service.fetch(db, Lesson, id)


@router.patch("/{id}/reschedule")
def reschedule(id: UUID, data: Move, db: DB, port: Port):
    return service.write(db, port, data, id, "reschedule")


@router.post("/{id}/cancel")
def cancel(id: UUID, data: Cancel, db: DB, port: Port):
    return service.write(db, port, data, id, "cancel")


@router.post("/{id}/start")
def start(id: UUID, db: DB, port: Port, data: Notes = Notes()):
    return service.write(db, port, data, id, "start")


@router.post("/{id}/complete")
def complete(id: UUID, db: DB, port: Port, data: Completion = Completion()):
    return service.write(db, port, data, id, "complete")


@router.post("/{id}/no-show")
def no_show(id: UUID, db: DB, port: Port, data: Notes = Notes()):
    return service.write(db, port, data, id, "no-show")

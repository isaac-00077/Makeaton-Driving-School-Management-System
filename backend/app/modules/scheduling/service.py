"""Scheduling decisions and transaction boundaries."""
from datetime import date, datetime, time, timedelta, timezone
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from backend.app.config import settings
from backend.app.database import utc_now
from backend.app.modules.instructors.models import Instructor
from backend.app.modules.learners.models import Learner
from backend.app.modules.vehicles.models import Vehicle
from .credits import CreditPort
from .models import Lesson, BLOCKING

IST = ZoneInfo("Asia/Kolkata")
NOTICE = timedelta(hours=3)


def conflict(message):
    raise HTTPException(409, message)


def day_start(day: date):
    return datetime.combine(day, time.min, IST)


def fetch(db, model, key, lock=False):
    row = db.get(model, key, with_for_update=lock, populate_existing=lock)
    if row is None:
        raise HTTPException(404, f"{model.__name__} not found.")
    return row


def enrollment(db, port: CreditPort, key, lock=False):
    row = port.load(db, key, lock)
    if row is None:
        raise HTTPException(404, "Enrollment not found.")
    return row


def eligible(e, learner, moving):
    if learner.id != e.learner_id or learner.status != "ACTIVE" or e.status != "ACTIVE":
        conflict("An active enrollment and learner are required.")
    if e.duration_minutes <= 0 or e.duration_minutes > 840:
        conflict("Invalid enrollment duration.")
    if moving:
        if e.reserved_lessons < 1 or e.remaining_lessons < e.reserved_lessons:
            conflict("Reservation unavailable.")
    elif e.remaining_lessons <= e.reserved_lessons:
        conflict("No unreserved lesson credits remain.")


def time_error(e, start, end, now):
    local = start.astimezone(IST)
    opening = day_start(local.date()) + timedelta(hours=6)
    if start < now:
        return "The start time has passed."
    if local.date() < e.enrollment_date:
        return "Lesson precedes enrollment."
    if start < opening or end > opening + timedelta(hours=14):
        return "Lessons must fit between 06:00 and 20:00 IST."
    if (start - opening) % timedelta(minutes=settings.lesson_slot_minutes):
        return f"Choose a {settings.lesson_slot_minutes}-minute slot from 06:00 IST."


def instructor_error(i, e, learner, start, end):
    if i.status != "AVAILABLE":
        return "Instructor unavailable."
    if i.vehicle_qualification not in (e.vehicle_type, "BOTH"):
        return "Instructor qualification does not match."
    if learner.preferred_instructor_gender not in (None, "ANY", i.gender):
        return "Instructor does not meet the learner's gender preference."
    if start.astimezone(IST).time() < i.shift_start or end.astimezone(IST).time() > i.shift_end:
        return "Lesson falls outside the instructor's shift."


def vehicle_error(v, e):
    if v.status != "AVAILABLE":
        return "Vehicle unavailable."
    if v.vehicle_type != e.vehicle_type:
        return "Vehicle type does not match."
    if v.vehicle_type == "CAR" and not v.is_dual_control:
        return "Car lessons require dual controls."


def overlaps(db, start, end, exclude=None):
    from sqlalchemy import inspect as sa_inspect
    from types import SimpleNamespace
    query = select(Lesson).where(Lesson.status.in_(BLOCKING),
                                 Lesson.start_time < end, Lesson.end_time > start)
    if exclude:
        query = query.where(Lesson.id != exclude)
    rows = list(db.scalars(query).all())
    # Also block practical lessons overlapping confirmed RTO driving test appointments
    if sa_inspect(db.connection()).has_table("driving_test_attempts"):
        from backend.app.modules.licences.models import DrivingTestAttempt
        dt_rows = db.scalars(
            select(DrivingTestAttempt).where(
                DrivingTestAttempt.status == "SCHEDULED",
                DrivingTestAttempt.appointment_time < end,
                DrivingTestAttempt.end_time > start,
            )
        ).all()
        for dt in dt_rows:
            rows.append(
                SimpleNamespace(
                    learner_id=dt.learner_id,
                    instructor_id=dt.instructor_id,
                    vehicle_id=dt.vehicle_id,
                    start_time=dt.appointment_time,
                    end_time=dt.end_time,
                )
            )
    return rows


def availability(db, port, enrollment_id, day, instructor_id=None, vehicle_id=None, lesson_id=None):
    e = enrollment(db, port, enrollment_id)
    learner = fetch(db, Learner, e.learner_id)
    if lesson_id:
        current = fetch(db, Lesson, lesson_id)
        if current.enrollment_id != e.id or current.learner_id != learner.id or current.status != "SCHEDULED":
            conflict("Select a scheduled lesson from this enrollment.")
    eligible(e, learner, bool(lesson_id))
    teachers = [fetch(db, Instructor, instructor_id)] if instructor_id else db.scalars(select(Instructor)).all()
    vehicles = [fetch(db, Vehicle, vehicle_id)] if vehicle_id else db.scalars(select(Vehicle)).all()
    vehicles = [v for v in vehicles if not vehicle_error(v, e)]
    opening = day_start(day) + timedelta(hours=6)
    busy = overlaps(db, opening, opening + timedelta(hours=14), lesson_id)
    now = utc_now()
    slots = []
    for offset in range(0, 841 - e.duration_minutes, settings.lesson_slot_minutes):
        start = opening + timedelta(minutes=offset)
        end = start + timedelta(minutes=e.duration_minutes)
        if time_error(e, start, end, now):
            continue
        occupied = [l for l in busy if l.start_time < end and l.end_time > start]
        if any(l.learner_id == learner.id for l in occupied):
            continue
        blocked_i = {l.instructor_id for l in occupied}
        blocked_v = {l.vehicle_id for l in occupied}
        instructors = [i.id for i in teachers if i.id not in blocked_i
                       and not instructor_error(i, e, learner, start, end)]
        cars = [v.id for v in vehicles if v.id not in blocked_v]
        if instructors and cars:
            slots.append(dict(start_time=start, end_time=end, instructor_ids=instructors, vehicle_ids=cars))
    return slots


def place(db, port, data, current=None, e=None):
    if current is None:
        e = enrollment(db, port, data.enrollment_id, True)
    learner = fetch(db, Learner, e.learner_id, True)
    eligible(e, learner, current is not None)
    teacher = fetch(db, Instructor, data.instructor_id or current.instructor_id, True)
    car = fetch(db, Vehicle, data.vehicle_id or current.vehicle_id, True)
    start = (data.start_time or current.start_time).astimezone(timezone.utc)
    end = start + timedelta(minutes=e.duration_minutes)
    error = (time_error(e, start, end, utc_now()) or instructor_error(teacher, e, learner, start, end)
             or vehicle_error(car, e))
    if error:
        conflict(error)
    for other in overlaps(db, start, end, current.id if current else None):
        if other.learner_id == learner.id:
            conflict("Learner already booked.")
        if other.instructor_id == teacher.id:
            conflict("Instructor already booked.")
        if other.vehicle_id == car.id:
            conflict("Vehicle already booked.")
    lesson = current or Lesson(id=uuid4(), enrollment_id=e.id, learner_id=learner.id,
                               pickup_address=data.pickup_address, notes=data.notes)
    lesson.start_time, lesson.end_time = start, end
    lesson.instructor_id, lesson.vehicle_id = teacher.id, car.id
    if current is None:
        port.apply(db, e, lesson.id, "reserve")
        db.add(lesson)
    return lesson


def transition(db, port, key, action, data):
    # First read only the enrollment ID. All writers take the enrollment lock first.
    eid = db.scalar(select(Lesson.enrollment_id).where(Lesson.id == key))
    if eid is None:
        raise HTTPException(404, "Lesson not found.")
    e = enrollment(db, port, eid, True)
    row = fetch(db, Lesson, key, True)
    if row.learner_id != e.learner_id or row.enrollment_id != e.id:
        conflict("Lesson does not belong to this enrollment.")
    expected = "IN_PROGRESS" if action == "complete" else "SCHEDULED"
    if row.status != expected:
        conflict(f"Only {expected} lessons allow this action.")
    now = utc_now()
    late = row.start_time - now < NOTICE
    if action == "reschedule":
        if data.origin == "LEARNER" and late:
            conflict("Late learner change. Cancel with a credit penalty and book again.")
        return place(db, port, data, row, e)
    if action == "cancel":
        penalty = late and data.origin == "LEARNER"
        row.status = "CANCELLED_LATE" if penalty else "CANCELLED"
        row.cancelled_at, row.cancelled_by, row.cancellation_reason = now, data.origin, data.reason
        port.apply(db, e, key, "consume" if penalty else "release")
        return row
    if now < row.start_time:
        conflict("The lesson has not started yet.")
    if data.notes is not None:
        row.notes = data.notes
    if action == "start":
        learner = fetch(db, Learner, row.learner_id, True)
        eligible(e, learner, True)
        instructor = fetch(db, Instructor, row.instructor_id, True)
        vehicle = fetch(db, Vehicle, row.vehicle_id, True)
        error = (instructor_error(instructor, e, learner, row.start_time, row.end_time)
                 or vehicle_error(vehicle, e))
        if error:
            conflict(error)
        row.status, row.attendance_status = "IN_PROGRESS", "PRESENT"
    elif action == "complete":
        row.status, row.completed_at = "COMPLETED", now
        row.actual_duration_minutes = data.actual_duration_minutes
        port.apply(db, e, key, "consume")
    elif action == "no-show":
        row.status, row.attendance_status = "NO_SHOW", "ABSENT"
        port.apply(db, e, key, "consume" if settings.no_show_consumes_credit else "release")
    return row


def write(db, port, data, key=None, action=None):
    # Authentication has already opened a transaction on this same session.
    try:
        result = place(db, port, data) if key is None else transition(db, port, key, action, data)
        db.commit()
        return result
    except IntegrityError as exc:
        db.rollback()
        if getattr(exc.orig, "sqlstate", None) == "23P01":
            conflict("Slot just taken. Refresh availability.")
        raise
    except Exception:
        db.rollback()
        raise

"""Standalone service tests. Only test metadata contains the enrollment double."""
from datetime import datetime, time, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import Column, Integer, String, Date, Uuid, ForeignKey, create_engine, event, select
from sqlalchemy.orm import Session

from backend.app.database import Base
from backend.app.modules.courses.models import Course
from backend.app.modules.enquiries.models import Enquiry  # noqa: F401
from backend.app.modules.enrollments.models import Enrollment
from backend.app.modules.scheduling import service as s
from backend.app.modules.scheduling.credits import SharedCredits
from backend.app.modules.scheduling.schemas import Booking, Cancel, Completion, Move, Notes

FixtureEnrollment = Enrollment


class Double:
    def __init__(self):
        self.keys = []

    def change(self, db, eid, lid, key):
        self.keys.append(key)
        e = db.get(Enrollment, eid)
        e.reserved_lessons += 1 if key.endswith(':reserve') else -1
        if key.endswith(':consume'):
            e.remaining_lessons -= 1

    reserve_credit = release_credit = consume_reserved_credit = change


def seed(db):
    l = s.Learner(full_name="Rahul", phone="9000000001", preferred_vehicle="CAR")
    i = s.Instructor(full_name="Neha", phone="9000000002", gender="FEMALE",
                     vehicle_qualification="BOTH", shift_start=time(6), shift_end=time(20), hourly_rate=300)
    v = s.Vehicle(name="One", registration_number=str(uuid4())[:12], vehicle_type="CAR",
                  model="Swift", is_dual_control=True)
    c = Course(code=f"CAR_{str(uuid4())[:8]}", name="Car Learner", vehicle_type="CAR",
               pricing_type="PACKAGE", price=7500, total_lessons=2, duration_minutes=45)
    db.add_all([i, v, l, c])
    db.flush()
    start = datetime(2032, 1, 2, 7, tzinfo=s.IST)
    e = Enrollment(
        learner_id=l.id,
        course_id=c.id,
        agreed_price=7500,
        vehicle_type="CAR",
        duration_minutes=45,
        total_lessons=2,
        remaining_lessons=2,
        reserved_lessons=0,
        enrollment_date=start.date(),
        status="ACTIVE",
    )
    db.add(e)
    db.commit()
    data = Booking(enrollment_id=e.id, instructor_id=i.id, vehicle_id=v.id, start_time=start)
    double = Double()
    return SimpleNamespace(db=db, e=e, l=l, i=i, v=v, c=c, data=data, start=start, double=double,
                           port=SharedCredits(Enrollment, double))


@pytest.fixture
def x(monkeypatch):
    engine = create_engine("sqlite://")
    @event.listens_for(engine, "connect")
    def sqlite_clock(conn, _):
        conn.create_function("TIMEZONE", 2, lambda zone, value:value)
    Base.metadata.create_all(engine)
    with Session(engine,expire_on_commit=False,autoflush=False) as db:
        @event.listens_for(db, "loaded_as_persistent")
        def aware(session, instance):
            if isinstance(instance,s.Lesson):
                fix(instance)
        def fix(row):
            for key in ("start_time","end_time"):
                value = getattr(row,key)
                if value and value.tzinfo is None:
                    row.__dict__[key] = value.replace(tzinfo=timezone.utc)
        def refreshed(row, ctx, attrs):
            fix(row)
        event.listen(s.Lesson,"refresh",refreshed)
        try:
            case = seed(db)
            case.now = case.start-timedelta(hours=4)
            monkeypatch.setattr(s,"utc_now",lambda:case.now)
            yield case
        finally:
            event.remove(s.Lesson,"refresh",refreshed)
    engine.dispose()


def book(x):
    return s.write(x.db,x.port,x.data)


@pytest.mark.parametrize("field,value",[
    ("e.status","CANCELLED"),("l.status","INACTIVE"),("e.reserved_lessons",2),
    ("i.vehicle_qualification","SCOOTER"),("i.shift_end",time(7,30)),("i.status","ON_LEAVE"),
    ("v.status","BREAKDOWN"),("v.status","MAINTENANCE"),("v.vehicle_type","SCOOTER"),
    ("v.is_dual_control",False),("l.preferred_instructor_gender","MALE"),
    ("e.enrollment_date",datetime(2032,1,3).date())])
def test_invalid(x,field,value):
    obj,key = field.split(".")
    setattr(getattr(x,obj),key,value)
    x.db.commit()
    with pytest.raises(HTTPException) as err:
        book(x)
    assert err.value.status_code==409 and not x.double.keys


def test_missing(x):
    x.data.enrollment_id=uuid4()
    with pytest.raises(HTTPException) as err:
        book(x)
    assert err.value.status_code==404


@pytest.mark.parametrize("hour,minute",[(5,45),(19,30),(7,1),(2,0)])
def test_hours(x,hour,minute):
    x.data.start_time=x.start.replace(hour=hour,minute=minute)
    with pytest.raises(HTTPException):
        book(x)


@pytest.mark.parametrize("same",["instructor_id","vehicle_id","learner_id"])
def test_overlaps(x,same):
    first=book(x)
    y=seed(x.db)
    if same=="learner_id":
        y.e.learner_id=x.l.id
        x.db.commit()
    else:
        setattr(y.data,same,getattr(first,same))
    y.data.start_time=x.start+timedelta(minutes=30)
    with pytest.raises(HTTPException) as err:
        book(y)
    assert same.split('_')[0] in err.value.detail.lower()
    y.data.start_time=x.start+timedelta(minutes=45)
    assert book(y).status=="SCHEDULED"


def test_reschedule(x):
    x.e.remaining_lessons=1
    x.db.commit()
    row=book(x)
    assert row.learner_id==x.l.id and row.end_time==x.start+timedelta(minutes=45)
    assert (x.e.remaining_lessons,x.e.reserved_lessons)==(1,1)
    slots=s.availability(x.db,x.port,x.e.id,x.start.date(),lesson_id=row.id)
    assert x.start in [slot["start_time"] for slot in slots]
    with pytest.raises(HTTPException):
        s.write(x.db,x.port,Move(start_time=x.start.replace(hour=21)),row.id,"reschedule")
    assert row.start_time==x.start
    x.now=x.start-timedelta(hours=1)
    with pytest.raises(HTTPException):
        s.write(x.db,x.port,Move(start_time=x.start+timedelta(minutes=15)),row.id,"reschedule")
    new=s.write(x.db,x.port,Move(origin="SCHOOL",start_time=x.start+timedelta(minutes=15)),row.id,"reschedule")
    assert new.id==row.id and len(x.double.keys)==1 and new.start_time==x.start+timedelta(minutes=15)


@pytest.mark.parametrize("minutes,origin,cost",[(181,"LEARNER",0),(180,"LEARNER",0),(179,"LEARNER",1),(1,"SCHOOL",0)])
def test_cancel(x,minutes,origin,cost):
    row=book(x)
    x.now=x.start-timedelta(minutes=minutes)
    data=Cancel(reason="change",origin=origin)
    s.write(x.db,x.port,data,row.id,"cancel")
    assert row.status==("CANCELLED_LATE" if cost else "CANCELLED")
    with pytest.raises(HTTPException):
        s.write(x.db,x.port,data,row.id,"cancel")
    assert (x.e.remaining_lessons,x.e.reserved_lessons)==(2-cost,0)
    assert book(x).id!=row.id


@pytest.mark.parametrize("action",["complete","no-show"])
def test_attendance(x,action):
    row=book(x)
    with pytest.raises(HTTPException):
        s.write(x.db,x.port,Notes(),row.id,"no-show")
    x.now=x.start
    if action=="complete":
        s.write(x.db,x.port,Notes(),row.id,"start")
    data=Completion(actual_duration_minutes=40)
    s.write(x.db,x.port,data,row.id,action)
    assert row.attendance_status==("PRESENT" if action=="complete" else "ABSENT")
    with pytest.raises(HTTPException):
        s.write(x.db,x.port,data,row.id,action)
    assert x.e.remaining_lessons==1 and x.e.reserved_lessons==0
    assert x.double.keys==[f"lesson:{row.id}:reserve",f"lesson:{row.id}:consume"]


def test_rollback(x):
    def fail(session,ctx,instances):
        if any(isinstance(r,s.Lesson) for r in session.new):
            raise RuntimeError("simulated write failure")
    event.listen(x.db,"before_flush",fail)
    with pytest.raises(RuntimeError):
        book(x)
    assert x.e.reserved_lessons==0 and x.db.scalar(select(s.Lesson)) is None


def test_school_replacement(x):
    row=book(x)
    y=seed(x.db)
    x.v.status="BREAKDOWN"
    x.db.commit()
    slots=s.availability(x.db,x.port,x.e.id,x.start.date(),lesson_id=row.id)
    assert all(x.v.id not in slot['vehicle_ids'] for slot in slots)
    moved=s.write(x.db,x.port,Move(origin="SCHOOL",vehicle_id=y.v.id),row.id,"reschedule")
    assert moved.vehicle_id==y.v.id and len(x.double.keys)==1


def test_credit_service_must_act(x):
    x.port.operations["reserve"]=lambda *args: None
    with pytest.raises(HTTPException):
        book(x)
    assert x.db.scalar(select(s.Lesson)) is None


def test_configurable_no_show(x,monkeypatch):
    monkeypatch.setattr(s.settings,"no_show_consumes_credit",False)
    row=book(x)
    x.now=x.start+timedelta(minutes=1)
    s.write(x.db,x.port,Notes(),row.id,"no-show")
    assert x.e.remaining_lessons==2 and x.e.reserved_lessons==0


@pytest.mark.parametrize("duration",[30,45,60])
def test_snapshot(x,duration):
    x.e.duration_minutes=duration
    x.db.commit()
    row=book(x)
    assert row.end_time-row.start_time==timedelta(minutes=duration)


def test_learner_mismatch(x):
    row=book(x)
    other=seed(x.db)
    x.e.learner_id=other.l.id
    x.db.commit()
    with pytest.raises(HTTPException):
        s.write(x.db,x.port,Cancel(origin="SCHOOL",reason="illness"),row.id,"cancel")
    assert len(x.double.keys)==1


def test_disruption_prevents_start(x):
    row=book(x)
    x.v.status="BREAKDOWN"
    x.db.commit()
    x.now=x.start
    with pytest.raises(HTTPException):
        s.write(x.db,x.port,Notes(),row.id,"start")
    assert row.status=="SCHEDULED" and x.e.reserved_lessons==1


def test_missing_reservation(x):
    row=book(x)
    x.e.reserved_lessons=0
    x.db.commit()
    with pytest.raises(HTTPException):
        s.write(x.db,x.port,Cancel(origin="SCHOOL",reason="closed"),row.id,"cancel")
    assert row.status=="SCHEDULED" and len(x.double.keys)==1

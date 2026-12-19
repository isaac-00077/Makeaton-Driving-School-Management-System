"""HTTP checks against the shared FastAPI app. No login or password fixture needed."""
import asyncio
import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.app.database import get_db
from backend.app.core.dependencies import require_admin
from backend.app.main import app
from backend.app.modules.scheduling.router import get_port
from backend.app.modules.scheduling import service
from .test_service import seed, Base


async def request(client,method,path,**kwargs):
    task=asyncio.create_task(client.request(method,path,**kwargs))
    while not task.done():
        await asyncio.sleep(.002)
    return await task


def test_protection():
    async def check():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url="http://test") as c:
            for path,methods in app.openapi()["paths"].items():
                if path.startswith("/api/v1/lessons"):
                    for method in methods:
                        response=await request(c,method,path.replace("{id}","00000000-0000-0000-0000-000000000001"))
                        assert response.status_code==401, (method,path,response.text)
    asyncio.run(check())


def _sqlite_engine(path):
    from sqlalchemy import event
    eng = create_engine("sqlite:///" + str(path))
    @event.listens_for(eng, "connect")
    def sqlite_clock(conn, _):
        conn.create_function("TIMEZONE", 2, lambda zone, value: value)
    return eng


def test_booking_http(monkeypatch,tmp_path):
    engine=_sqlite_engine(tmp_path/"test.db")
    Base.metadata.create_all(engine)
    sessions=sessionmaker(engine,expire_on_commit=False,autoflush=False)
    with sessions() as db:
        case=seed(db)
    def session():
        with sessions() as db:
            yield db
    monkeypatch.setitem(app.dependency_overrides,get_db,session)
    monkeypatch.setitem(app.dependency_overrides,require_admin,lambda:object())
    monkeypatch.setattr(service,"utc_now",lambda:case.start-service.NOTICE)
    async def check():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url="http://test") as c:
            path="/api/v1/lessons"
            data=case.data.model_dump(mode="json")
            response=await request(c,"POST",path,json=data)
            assert response.status_code==201 and response.json()["learner_id"]==str(case.l.id)
            assert (await request(c,"POST",path,json=data)).status_code==409
            for key in ("learner_id","end_time","duration_minutes"):
                assert (await request(c,"POST",path,json={**data,key:1})).status_code==422
            slots=await request(c,"GET",path+"/availability",params={"date":"2032-01-02","enrollment_id":case.e.id})
            assert slots.status_code==200
            assert (await request(c,"GET",path)).json()["total"]==1
            assert (await request(c,"GET",path+"/stats")).json()["upcoming"]==1
            assert (await request(c,"GET",path+"/impacted")).json()==[]
            with sessions() as db:
                db.get(service.Vehicle,case.v.id).status="BREAKDOWN"
                db.commit()
            assert (await request(c,"GET",path+"/impacted")).json()[0]["id"]==response.json()["id"]
    asyncio.run(check())
    engine.dispose()


def test_simultaneous_http_with_serialized_sqlite(monkeypatch,tmp_path):
    """Exercise two real requests. SQLite BEGIN IMMEDIATE emulates serialized writers only."""
    from sqlalchemy import event, select, func
    from .test_service import FixtureEnrollment
    engine=_sqlite_engine(tmp_path/"race.db")
    @event.listens_for(engine,"begin")
    def begin(conn):
        conn.exec_driver_sql("BEGIN IMMEDIATE")
    Base.metadata.create_all(engine)
    sessions=sessionmaker(engine,expire_on_commit=False,autoflush=False)
    with sessions() as db:
        a,b=seed(db),seed(db)
        b.data.vehicle_id=a.v.id
    def session():
        with sessions() as db:
            yield db
    monkeypatch.setitem(app.dependency_overrides,get_db,session)
    monkeypatch.setitem(app.dependency_overrides,require_admin,lambda:object())
    monkeypatch.setitem(app.dependency_overrides,get_port,lambda:a.port)
    monkeypatch.setattr(service,"utc_now",lambda:a.start-service.NOTICE)
    async def check():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url="http://test") as c:
            responses=await asyncio.gather(*(request(c,"POST","/api/v1/lessons",json=x.data.model_dump(mode="json")) for x in (a,b)))
            assert sorted(r.status_code for r in responses)==[201,409]
    asyncio.run(check())
    with sessions() as db:
        assert db.scalar(select(func.count(service.Lesson.id)))==1
        assert db.scalar(select(func.sum(FixtureEnrollment.reserved_lessons)))==1
    engine.dispose()


def test_signed_admin_and_inactive_user(monkeypatch,tmp_path):
    import secrets
    from backend.app.config import settings
    from backend.app.core.security import create_access_token
    from backend.app.modules.auth.models import User
    engine=_sqlite_engine(tmp_path/"auth.db")
    Base.metadata.create_all(engine)
    sessions=sessionmaker(engine,expire_on_commit=False)
    monkeypatch.setattr(settings,"jwt_secret_key",secrets.token_hex(40))
    with sessions() as db:
        admin=User(full_name="Test",email="schedule@example.test",role="ADMIN",
                   password_hash="disabled",is_active=True)
        db.add(admin)
        db.commit()
        token,_=create_access_token(user_id=admin.id,role=admin.role)
    def session():
        with sessions() as db:
            yield db
    monkeypatch.setitem(app.dependency_overrides,get_db,session)
    async def check():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url="http://test",
                                     headers={"Authorization":"Bearer "+token}) as c:
            response=await request(c,"GET","/api/v1/lessons")
            assert response.status_code==200
            with sessions() as db:
                db.get(User,admin.id).is_active=False
                db.commit()
            assert (await request(c,"GET","/api/v1/lessons")).status_code==401
    asyncio.run(check())
    engine.dispose()

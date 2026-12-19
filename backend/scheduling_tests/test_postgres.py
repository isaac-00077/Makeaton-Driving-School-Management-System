"""Run the pending migration on disposable PostgreSQL storage only."""
from concurrent.futures import ThreadPoolExecutor
from io import StringIO
import os
from pathlib import Path
import subprocess
from threading import Barrier
from uuid import uuid4

from alembic.migration import MigrationContext
from alembic.operations import Operations
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from backend.alembic.versions import round2_lessons
from backend.app.config import settings
from backend.app.modules.scheduling import service
from .test_service import Base, seed, book


def migration(monkeypatch):
    output = StringIO()
    ctx = MigrationContext.configure(dialect_name="postgresql", opts={
        "as_sql":True, "output_buffer":output, "target_metadata":Base.metadata})
    monkeypatch.setattr(round2_lessons, "op", Operations(ctx))
    round2_lessons.create_lessons()
    return output.getvalue()


def test_postgres_guards(tmp_path,monkeypatch):
    bindir = Path(subprocess.check_output(["pg_config","--bindir"],text=True).strip())
    cluster = tmp_path / "cluster"
    subprocess.run([bindir/"initdb","-D",cluster,"--auth-local=peer","--auth-host=reject",
                    "--locale=C","--encoding=UTF8","--no-instructions"],check=True)
    sql = ""
    for table in ("instructors","vehicles","learners","enrollments"):
        sql += f"CREATE TABLE {table}(id uuid PRIMARY KEY); INSERT INTO {table} SELECT md5(n::text)::uuid FROM generate_series(1,4) n;\n"
    sql += migration(monkeypatch)

    def insert(ids,start,finish,status='SCHEDULED'):
        refs = ",".join(f"md5('{n}')::uuid" for n in ids)
        return f"""INSERT INTO lessons(id,enrollment_id,learner_id,instructor_id,vehicle_id,
            start_time,end_time,status,attendance_status) VALUES(gen_random_uuid(),md5('1')::uuid,
            {refs},'2032-01-01 {start}+05:30','2032-01-01 {finish}+05:30','{status}','PENDING');"""

    sql += insert([1,1,1],"07:00","07:45")
    for k,field in enumerate(("learner","instructor","vehicle")):
        ids = [2,2,2]
        ids[k] = 1
        sql += f"""DO $$ BEGIN {insert(ids,"07:30","08:15")}
            RAISE EXCEPTION 'Missed {field} clash';
            EXCEPTION WHEN exclusion_violation THEN RAISE NOTICE 'blocked {field}'; END $$;"""
    sql += insert([1,1,1],"07:45","08:30")
    sql += insert([1,1,1],"07:15","08:00","CANCELLED")
    sql += "SELECT count(*) AS accepted FROM lessons;"
    result=subprocess.run([bindir/"postgres","--single","-D",cluster,"-j","-c","log_min_messages=notice","postgres"],
        input=sql+"\n\n",capture_output=True,text=True,check=True)
    output = result.stdout+result.stderr
    assert "ERROR:" not in output and 'accepted = "3"' in output,output
    for field in ("learner","instructor","vehicle"):
        assert "blocked "+field in output


def test_simultaneous_bookings(monkeypatch):
    # Only explicitly provisioned, disposable databases named firstgear_test_*.
    url = os.getenv("SCHEDULING_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set SCHEDULING_TEST_DATABASE_URL to a fresh firstgear_test_* database")
    parsed = make_url(url)
    assert parsed.get_backend_name()=="postgresql" and parsed.database.startswith("firstgear_test_")
    assert parsed.database != settings.db_name
    engine = create_engine(url)
    schema = "race_"+uuid4().hex
    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS btree_gist"))
        conn.execute(text("CREATE SCHEMA "+schema))
        conn.execute(text("SET LOCAL search_path TO "+schema+",public"))
        for table in Base.metadata.sorted_tables:
            if table.name!="lessons":
                table.create(conn)
        conn.exec_driver_sql(migration(monkeypatch))
    barrier=Barrier(2)
    with Session(engine,expire_on_commit=False) as db:
        db.execute(text("SET search_path TO "+schema+",public"))
        a,b=seed(db),seed(db)
        b.data.vehicle_id=a.v.id
    monkeypatch.setattr(service,"utc_now",lambda:a.start-service.NOTICE)

    def worker(case):
        with Session(engine,expire_on_commit=False,autoflush=False) as db:
            db.execute(text("SET LOCAL search_path TO "+schema+",public"))
            db.execute(text("SET LOCAL lock_timeout='5s'"))
            case.db=db
            barrier.wait(timeout=5)
            try:
                book(case)
                return 201
            except service.HTTPException as exc:
                return exc.status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(worker,[a,b]))==[201,409]
    with engine.connect() as conn:
        assert conn.scalar(text(f"SELECT count(*) FROM {schema}.lessons"))==1
        assert conn.scalar(text(f"SELECT sum(reserved_lessons) FROM {schema}.enrollments"))==1
    engine.dispose()

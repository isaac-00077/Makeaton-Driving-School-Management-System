# Round 2B · Scheduling handoff

The existing FirstGear application mounts scheduling behind require_admin. This branch has no enrollment implementation. Until the real adapter and tables are present the API returns 503 to authenticated administrators. Existing dashboard metrics use their original query. No migration runs on application startup.

## Integration sequence

1. Coordinate with the enrollment owner on the integrated code base. Confirm that backend.app.modules.enrollments.models exports Enrollment and that backend.app.modules.enrollments.credit_service exports the synchronous functions below. Use one Python package root, backend.app, and the same Base and Session. Check the real credit ledger's FK timing and exception behaviour.
2. In backend/alembic/env.py import the actual course, enrollment and ledger models first, then add `from backend.app.modules.scheduling import models as scheduling_models`. Avoid autogenerating a second lessons migration.
3. From the repository root run the commands below after the enrollment revision is present. Verify the enrollment revision actually creates enrollments.id as a UUID. Resolve any competing history with the teammate before proceeding. The existing head at development time was 22252d102e5c.
   
   ```bash
   .venv/bin/python -m alembic -c backend/alembic.ini heads
   .venv/bin/python -m alembic -c backend/alembic.ini history
   ```

4. In backend/alembic/pending/round2_lessons.py replace **only the down_revision assignment** with the actual enrollment revision ID. Keep the placeholder guard. If later revisions already follow enrollment, coordinate a linear successor or merge with the owner. Never rewrite a revision already applied elsewhere. Move the file once, then check that there is a single head.

   ```bash
   mv backend/alembic/pending/round2_lessons.py backend/alembic/versions/
   .venv/bin/python -m alembic -c backend/alembic.ini heads
   .venv/bin/python -m alembic -c backend/alembic.ini upgrade head --sql > /tmp/firstgear-review.sql
   ```

5. Review the SQL. First target a disposable integrated PostgreSQL database using the existing DB_* environment settings. Confirm the intended target before migrating. The following commands assume the existing pinned requirements and frontend dependencies are installed.

   ```bash
   .venv/bin/python -m alembic -c backend/alembic.ini upgrade head
   .venv/bin/python -m alembic -c backend/alembic.ini current
   .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
   ```

6. In another terminal run `npm --prefix frontend ci` and `npm --prefix frontend run dev`. Sign in through the existing admin page. Use /scheduling. Verify against a real active enrollment and inspect both enrollment counters and ledger events after each step. Only promote the coordinated migration after these checks. The migration refuses a destructive downgrade.

## Data contract

The lessons primary key is a UUID. enrollment_id, learner_id, instructor_id and vehicle_id are indexed UUID foreign keys. The enrollment is authoritative for learner_id. Every transition checks the relationship under lock. The booking schema rejects separate learner, end and duration inputs.

start_time, end_time, cancelled_at, completed_at, created_at and updated_at use timestamptz. End must follow start. Start time and status are indexed. The database checks the status, attendance, cancellation origin and positive actual_duration_minutes. pickup_address, notes, cancellation_reason, cancelled_by, cancelled_at, completed_at and actual_duration_minutes are optional. The shared timestamp mixin supplies audit values.

The adapter reads id, learner_id, status, enrollment_date, duration_minutes, vehicle_type, remaining_lessons and reserved_lessons. Booking requires ACTIVE enrollment and learner, with remaining_lessons greater than reserved_lessons. Rescheduling reuses its existing reservation, even when no additional credits are available. All duration calculations use the enrollment snapshot.

## Admin API

All paths below follow /api/v1/lessons. Use an existing admin bearer token. UUID path parameters identify lessons. Validation errors return 422, missing entities 404, conflicts 409 and absent integration 503.

| Method and suffix | Input and result |
| --- | --- |
| GET /availability | enrollment_id and date YYYY-MM-DD. Optional instructor_id, vehicle_id and lesson_id for a move. Each slot returns start_time, end_time, instructor_ids and vehicle_ids. Any pairing within that slot is valid at read time. |
| POST collection | enrollment_id, instructor_id, vehicle_id, start_time with offset, optional notes and pickup_address. Returns 201 and the saved row. |
| GET collection | Inclusive IST date_from and date_to, learner_id, enrollment_id, vehicle_id, instructor_id, status, upcoming, page and page_size (1–100, default 20). Returns items, total, page and page_size. |
| GET /impacted | Upcoming scheduled rows with a non-available teacher or vehicle. Optional instructor_id and vehicle_id. |
| GET /stats | Today's scheduled date count across all states, upcoming scheduled count, all-time completed and both cancellation types. |
| GET /{id} | One saved lesson. |
| PATCH /{id}/reschedule | At least one of start_time, instructor_id or vehicle_id. origin defaults to LEARNER. |
| POST /{id}/cancel | origin LEARNER or SCHOOL and nonblank reason. |
| POST /{id}/start | Optional notes. Sets IN_PROGRESS and PRESENT. |
| POST /{id}/complete | Optional notes and actual_duration_minutes (1–1440). Sets COMPLETED and completed_at. |
| POST /{id}/no-show | Optional notes. Sets NO_SHOW and ABSENT. |

## Availability and concurrency

Enumerate slots from 06:00 IST through the latest start that finishes by 20:00. LESSON_SLOT_MINUTES defaults to 15. The date cannot precede enrollment and a new slot cannot start in the past. Compare aware instants and store UTC. A teacher must be AVAILABLE, qualified for the vehicle type or BOTH, match an explicit MALE or FEMALE preference, and cover the full interval. ANY and null impose no preference. A vehicle must be AVAILABLE and match the type. Cars require dual controls.

A lesson blocks a request if existing.start < requested.end and existing.end > requested.start. SCHEDULED, IN_PROGRESS and COMPLETED block each of the three resources. Exclude the lesson being moved. Ends may touch starts. Availability loads the day's occupied intervals once, then filters candidates for each start. Booking repeats validation during the write.

For an existing lesson, first read only the enrollment ID. Lock enrollment, then existing lesson if applicable, then learner, instructor and vehicle for placement. Existing resource updates also acquire row locks when they write. PostgreSQL READ COMMITTED gives the overlap query a fresh snapshot after waiting on the locks. Commit once. On any error roll back. A GiST exclusion violation (23P01) becomes 409. Three partial exclusions use btree_gist with [) tstzrange. This protects direct writes as well.

If CREATE EXTENSION fails for permissions, ask the database owner to enable btree_gist. If that is impossible, the explicitly coordinated fallback is `python -m alembic -c backend/alembic.ini -x lessons_lock_only=true upgrade head` on the still-unapplied revision. This skips the extension and exclusions. Every writer must then use the same ordered locks under READ COMMITTED. Direct SQL writers are unprotected in that mode. Record which databases used the fallback and add constraints through a later migration when available.

## Credit effects and state changes

The shared service receives (db, enrollment_id, lesson_id, idempotency_key) and must never commit. The key is lesson:{UUID}:reserve, :release or :consume. The adapter flushes and checks persisted counter deltas. A failed operation or unexpected counter result aborts the transaction. Scheduling never adjusts counters directly. consume_unreserved_credit is deliberately unused because every lesson must already have a reservation.

| Event | Required state | New state | Shared service | Remaining / reserved change |
| --- | --- | --- | --- | --- |
| Book | Active enrollment | SCHEDULED, PENDING | reserve_credit | 0 / +1 |
| Move or replace | SCHEDULED | SCHEDULED | None | 0 / 0 |
| School cancellation or learner notice at least 3 hours | SCHEDULED | CANCELLED | release_credit | 0 / -1 |
| Learner notice under 3 hours | SCHEDULED | CANCELLED_LATE | consume_reserved_credit | -1 / -1 |
| Start | SCHEDULED | IN_PROGRESS | None | 0 / 0 |
| Finish | IN_PROGRESS | COMPLETED | consume_reserved_credit | -1 / -1 |
| Absent | SCHEDULED | NO_SHOW | consume_reserved_credit by default | -1 / -1 |

Server time controls attendance and notice. Starting, completing and no-show require the scheduled start to have arrived. NO_SHOW_CONSUMES_CREDIT=false releases instead. Terminal repeats return 409 without another ledger call. A learner-requested late move returns 409. Staff must explicitly cancel with the penalty and book anew. A school move keeps the lesson UUID and reservation. For leave or breakdown, select an impacted lesson, choose School, select a valid replacement or cancel as School. No automatic deletion or external notification occurs.

A reservation receives a generated lesson ID before the lesson INSERT. Confirm that any ledger FK to lessons is deferred until commit or coordinate a flush of the lesson before the reservation inside the same transaction. Validate the real service's locking, ledger uniqueness, delta rules and error mapping before enabling writes.

## Frontend contract and verification

The existing protected dashboard uses Axios, TanStack Query and Sonner. Scheduling.jsx provides an agenda by day, seven days starting at the selected date and upcoming from that date. Dashboard stats use an independent query. The booking dialog calls GET /learners/{id}/enrollments (array or items), /enrollments/{id} and /courses/{id} under /api/v1. Confirm enrollment responses include id, course_id, status, duration_minutes, remaining_lessons and reserved_lessons. The optional pickup field defaults to the learner profile. Availability includes the original lesson ID on replacement.

Run the independent suite from this branch before activating real enrollment metadata. Its test-only enrollment mapping uses the same table name. Keep it isolated from real enrollment imports. The PostgreSQL race test uses SCHEDULING_TEST_DATABASE_URL pointing at a separate disposable postgresql+psycopg database named firstgear_test_* with schema creation and extension permission. It creates a unique test schema and leaves cleanup to the disposable database owner. The standalone constraint test needs PostgreSQL binaries and a non-root user. Existing regression tests require a different disposable TEST_DATABASE_URL and truncate fixtures. Never use development data.

```bash
.venv/bin/python -m pytest backend/scheduling_tests -q
.venv/bin/python -m pytest backend/tests -q
npm --prefix frontend run build
```

For final integration use the actual service and a fresh migrated database. Book two concurrent requests for the same vehicle with different instructors and learners. Expect one 201, one 409 and one reservation. Verify a back-to-back booking succeeds. Move a booking at zero additional available credits. Cancel at 180 and 179 minutes, cancel as school, complete and mark absent on separate rows. Repeat terminal actions. Check ledger keys, counters, dashboard and calendar after reload. Test a real ledger failure and verify both writes roll back.

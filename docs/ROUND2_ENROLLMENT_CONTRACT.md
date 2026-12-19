# FirstGear — Round 2 Enrollment & Credit Service Contract

**Branch:** `feature/courses-enrollments`  
**Latest Alembic Migration Revision ID:** `85a43e6aef19` (`down_revision = '992d8a1837bf'`)  
**Audience:** Teammate implementing Lesson Scheduling, Attendance, Cancellation, and Lesson Completion.

> Your final Round 2 scheduling Alembic migration **must** chain from `85a43e6aef19` (do not create a parallel root revision or modify existing migrations).

---

## 1. Shared Database Schema

All primary keys and foreign keys are `UUID`. All timestamps are UTC `TIMESTAMPTZ`. Monetary fields use `NUMERIC(12,2)`. Enum fields use `VARCHAR` + explicit SQL `CHECK` constraints.

### `courses`
- `id`: `UUID` PK
- `code`: `VARCHAR(50)` UNIQUE NOT NULL (`TWO_WHEELER`, `CAR_LEARNER`, `CAR_LICENCE`, `REFRESHER`)
- `name`: `VARCHAR(150)` NOT NULL
- `description`: `TEXT` NULL
- `vehicle_type`: `VARCHAR(20)` NOT NULL (`CAR` | `SCOOTER`)
- `pricing_type`: `VARCHAR(20)` NOT NULL (`PACKAGE` | `PER_LESSON`)
- `price`: `NUMERIC(12,2)` NOT NULL (`>= 0`)
- `total_lessons`: `INTEGER` NULL (required `> 0` for `PACKAGE`)
- `duration_minutes`: `INTEGER` NOT NULL (`> 0`)
- `includes_pickup`: `BOOLEAN` NOT NULL DEFAULT `false`
- `includes_theory`: `BOOLEAN` NOT NULL DEFAULT `false`
- `simulator_sessions`: `INTEGER` NOT NULL DEFAULT `0` (`>= 0`)
- `includes_licence_service`: `BOOLEAN` NOT NULL DEFAULT `false`
- `includes_rto_booking`: `BOOLEAN` NOT NULL DEFAULT `false`
- `includes_test_vehicle`: `BOOLEAN` NOT NULL DEFAULT `false`
- `requires_driving_licence`: `BOOLEAN` NOT NULL DEFAULT `false`
- `extra_lesson_price`: `NUMERIC(12,2)` NULL (`>= 0`)
- `is_active`: `BOOLEAN` NOT NULL DEFAULT `true`
- `created_at`, `updated_at`: `TIMESTAMPTZ` NOT NULL

### `enrollments`
- `id`: `UUID` PK
- `learner_id`: `UUID` FK → `learners.id` (`ON DELETE RESTRICT`) NOT NULL
- `course_id`: `UUID` FK → `courses.id` (`ON DELETE RESTRICT`) NOT NULL
- `agreed_price`: `NUMERIC(12,2)` NOT NULL *(snapshotted at enrollment)*
- `vehicle_type`: `VARCHAR(20)` NOT NULL (`CAR` | `SCOOTER`) *(snapshotted)*
- `duration_minutes`: `INTEGER` NOT NULL (`> 0`) *(snapshotted)*
- `total_lessons`: `INTEGER` NOT NULL (`>= 0`)
- `remaining_lessons`: `INTEGER` NOT NULL (`>= 0`)
- `reserved_lessons`: `INTEGER` NOT NULL DEFAULT `0` (`>= 0`)
- `enrollment_date`: `DATE` NOT NULL
- `status`: `VARCHAR(20)` NOT NULL (`ACTIVE` | `COMPLETED` | `CANCELLED`)
- `notes`: `TEXT` NULL
- `created_at`, `updated_at`: `TIMESTAMPTZ` NOT NULL

**Database invariants enforced by CHECK constraints:**
- `0 <= reserved_lessons <= remaining_lessons <= total_lessons`
- Partial unique index `uq_enrollments_active_learner_course` on `(learner_id, course_id) WHERE status = 'ACTIVE'`
- `available_lessons` is **never stored** — always computed as `remaining_lessons - reserved_lessons`.
- `consumed_lessons` is computed as `total_lessons - remaining_lessons`.

### `lesson_credit_transactions` (append-only)
- `id`: `UUID` PK
- `enrollment_id`: `UUID` FK → `enrollments.id` (`ON DELETE RESTRICT`) NOT NULL
- `lesson_id`: `UUID` NULL *(intentionally no FK yet — FK to `lessons.id` can be added in Round 2 integration)*
- `transaction_type`: `VARCHAR(30)` NOT NULL
- `quantity`: `INTEGER` NOT NULL (`> 0`)
- `amount`: `NUMERIC(12,2)` NULL (`>= 0`)
- `idempotency_key`: `VARCHAR(150)` UNIQUE NOT NULL
- `notes`: `TEXT` NULL
- `created_at`: `TIMESTAMPTZ` NOT NULL

Allowed `transaction_type` values:
`INITIAL_ALLOCATION`, `EXTRA_ALLOCATION`, `RESERVE`, `RELEASE`, `CONSUME_RESERVED`, `CONSUME_UNRESERVED`, `ADJUSTMENT_ADD`, `ADJUSTMENT_REMOVE`.

---

## 2. Credit Service Integration Contract

**Module path:** `backend.app.modules.enrollments.credit_service`

```python
from backend.app.modules.enrollments.credit_service import (
    reserve_credit,
    release_credit,
    consume_reserved_credit,
    consume_unreserved_credit,
    EnrollmentNotFoundError,          # HTTP 404
    EnrollmentStateError,             # HTTP 409
    InsufficientCreditsError,         # HTTP 409
    DuplicateCreditTransactionError,  # HTTP 409
    InvalidReservationStateError,     # HTTP 409
)
```

### Signatures
```python
def reserve_credit(
    db: Session,
    enrollment_id: UUID,
    lesson_id: UUID,
    idempotency_key: str,
    notes: str | None = None,
) -> LessonCreditTransaction: ...

def release_credit(
    db: Session,
    enrollment_id: UUID,
    lesson_id: UUID,
    idempotency_key: str,
    notes: str | None = None,
) -> LessonCreditTransaction: ...

def consume_reserved_credit(
    db: Session,
    enrollment_id: UUID,
    lesson_id: UUID,
    idempotency_key: str,
    notes: str | None = None,
) -> LessonCreditTransaction: ...

def consume_unreserved_credit(
    db: Session,
    enrollment_id: UUID,
    lesson_id: UUID,
    idempotency_key: str,
    notes: str | None = None,
) -> LessonCreditTransaction: ...
```

### Transaction Ownership & Lock Ordering
1. **Caller owns the transaction.** None of these functions call `db.commit()` or `db.close()`. They call `db.flush()` so your scheduling service can execute lesson creation/update and credit accounting **atomically in one transaction**.
2. **Row-level locking:** Each call executes `SELECT ... FROM enrollments WHERE id = :id FOR UPDATE` **first**, then checks `idempotency_key` and ledger state for `(enrollment_id, lesson_id)`.
3. **Exception mapping:** All conflict exceptions subclass `backend.app.core.exceptions.ConflictError` (automatically mapped to **HTTP `409`** by FastAPI exception handlers). `EnrollmentNotFoundError` subclasses `NotFoundError` (**HTTP `404`**).
4. **Recommended idempotency key convention:**
   - Reserve: `f"lesson:{lesson_id}:reserve"`
   - Release: `f"lesson:{lesson_id}:release"`
   - Consume reserved: `f"lesson:{lesson_id}:consume_reserved"`
   - Consume unreserved: `f"lesson:{lesson_id}:consume_unreserved"`

---

## 3. Credit Lifecycle Example

For a `CAR_LEARNER` enrollment (20 lessons, ₹7500):

| Step | Action | `total` | `remaining` | `reserved` | `available` | Ledger Event |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| 1 | Enroll learner | 20 | 20 | 0 | 20 | `INITIAL_ALLOCATION` (20, ₹7500) |
| 2 | Book Lesson #1 | 20 | 20 | 1 | 19 | `RESERVE` (1, `lesson_id=L1`) |
| 3 | Complete Lesson #1 | 20 | 19 | 0 | 19 | `CONSUME_RESERVED` (1, `lesson_id=L1`) |
| 4 | Book Lesson #2 | 20 | 19 | 1 | 18 | `RESERVE` (1, `lesson_id=L2`) |
| 5 | Cancel L2 (no penalty) | 20 | 19 | 0 | 19 | `RELEASE` (1, `lesson_id=L2`) |
| 6 | Add 2 extra lessons | 22 | 21 | 0 | 21 | `EXTRA_ALLOCATION` (2, ₹900) |

---

## 4. API Endpoint Summary (All Admin JWT Protected)

### Courses (`/api/v1/courses`)
- `POST /api/v1/courses` → `201`
- `GET /api/v1/courses?search=&vehicle_type=&pricing_type=&is_active=&page=&page_size=` → `200`
- `GET /api/v1/courses/{course_id}` → `200` | `404`
- `PATCH /api/v1/courses/{course_id}` → `200` | `404` | `409`
- `PATCH /api/v1/courses/{course_id}/activate` → `200`
- `PATCH /api/v1/courses/{course_id}/deactivate` → `200`

### Enrollments (`/api/v1/enrollments`)
- `POST /api/v1/enrollments` → `201` | `404` | `409` | `422`
- `GET /api/v1/enrollments?search=&course_id=&learner_id=&status=&page=&page_size=` → `200`
- `GET /api/v1/enrollments/{enrollment_id}` → `200` | `404`
- `GET /api/v1/learners/{learner_id}/enrollments` → `200` | `404`
- `GET /api/v1/enrollments/{enrollment_id}/credits` → `200` | `404`
- `GET /api/v1/enrollments/{enrollment_id}/credit-transactions` → `200` | `404`
- `POST /api/v1/enrollments/{enrollment_id}/extra-lessons` → `201` | `404` | `409` | `422`
- `PATCH /api/v1/enrollments/{enrollment_id}/cancel` → `200` | `404` | `409` *(blocked if `reserved_lessons > 0`)*
- `PATCH /api/v1/enrollments/{enrollment_id}/complete` → `200` | `404` | `409` *(requires `remaining == 0` and `reserved == 0`)*

---

## 5. Seeded Courses (`python -m backend.scripts.seed_courses`)

| Code | Name | Vehicle | Pricing | Price (INR) | Lessons | Duration | Extra/Lesson | Special |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| `TWO_WHEELER` | Two-Wheeler Course | `SCOOTER` | `PACKAGE` | 3500.00 | 10 | 30 min | 350.00 | Theory |
| `CAR_LEARNER` | Car Learner Course | `CAR` | `PACKAGE` | 7500.00 | 20 | 45 min | 450.00 | Pickup, Theory, 4 Sim |
| `CAR_LICENCE` | Car + Licence Course | `CAR` | `PACKAGE` | 10500.00 | 20 | 45 min | 450.00 | Pickup, Theory, 4 Sim, Licence/RTO/Test Car |
| `REFRESHER` | Refresher Course | `CAR` | `PER_LESSON` | 700.00 | flexible | 60 min | 700.00 | Requires existing driving licence |

## 6. Shared Files Modified in Round 2A
- `backend/alembic/env.py` — registered `courses` and `enrollments` models.
- `backend/app/main.py` — registered `courses_router`, `enrollments_router`, and added `active_courses`, `total_enrollments`, `active_enrollments`, `completed_enrollments` to `/api/v1/dashboard/summary`.
- `frontend/src/App.jsx` — added `/courses`, `/enrollments`, `/enrollments/:enrollmentId` routes.
- `frontend/src/layouts/DashboardLayout.jsx` — enabled `Courses` and `Enrollments` sidebar items and breadcrumbs.
- `frontend/src/components/StatusBadge.jsx` — added `EnrollmentStatusBadge`, `PricingTypeBadge`, `TransactionTypeBadge`.
- `frontend/src/pages/Dashboard.jsx` — added live course & enrollment KPI cards.
- `frontend/src/pages/learners/LearnerProfilePage.jsx` — added live Enrollments section + Enroll button.

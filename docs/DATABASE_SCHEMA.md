# FirstGear — Database Schema

PostgreSQL database: `firstgear_db`  
Schema management: Alembic (`backend/alembic/versions/4e5be8c95820_initial_users_enquiries_learners.py`)

## Shared Conventions

- Table names: lowercase, plural, `snake_case`.
- Column names: `snake_case`.
- Primary keys & foreign keys: `UUID` (generated automatically in application via `uuid.uuid4`).
- Timestamps: `TIMESTAMPTZ` stored in UTC (`TIMEZONE('utc', CURRENT_TIMESTAMP)` server default).
- Preferred lesson times: `TIME`.
- Future monetary values: `NUMERIC` (not `FLOAT`).
- Enum values: `VARCHAR` + explicit SQL `CHECK` constraints (avoids incompatible PostgreSQL native `ENUM` types across modules).
- Naming convention for constraints:
  - PK: `pk_<table>`
  - FK: `fk_<table>_<column>_<referred_table>`
  - Check: `ck_<table>_<name>`
  - Index: `ix_<table>_<column>`

---

## Tables

### 1. `users`

Stores authenticated platform accounts (`ADMIN` role only in Phase 1).

| Column | Type | Nullable | Default | Constraints / Indexes |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | NO | `uuid4()` | PRIMARY KEY |
| `full_name` | `VARCHAR(100)` | NO | — | — |
| `email` | `VARCHAR(255)` | NO | — | UNIQUE, INDEX (`ix_users_email`) |
| `password_hash` | `VARCHAR(512)` | NO | — | Argon2 hash only |
| `role` | `VARCHAR(20)` | NO | `'ADMIN'` | CHECK `role IN ('ADMIN')` |
| `is_active` | `BOOLEAN` | NO | `true` | — |
| `created_at` | `TIMESTAMPTZ` | NO | UTC now | — |
| `updated_at` | `TIMESTAMPTZ` | NO | UTC now | — |

### 2. `enquiries`

Stores prospective customer enquiries from phone, WhatsApp, or walk-ins. Enquiries are never permanently deleted.

| Column | Type | Nullable | Default | Constraints / Indexes |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | NO | `uuid4()` | PRIMARY KEY |
| `full_name` | `VARCHAR(100)` | NO | — | INDEX (`ix_enquiries_full_name`) |
| `phone` | `VARCHAR(15)` | NO | — | INDEX (`ix_enquiries_phone`) |
| `email` | `VARCHAR(255)` | YES | `NULL` | — |
| `source` | `VARCHAR(20)` | NO | — | INDEX, CHECK `source IN ('PHONE', 'WHATSAPP', 'WALK_IN')` |
| `interested_vehicle` | `VARCHAR(20)` | NO | — | INDEX, CHECK `interested_vehicle IN ('CAR', 'SCOOTER')` |
| `has_learner_licence` | `BOOLEAN` | NO | `false` | — |
| `preferred_time` | `TIME` | YES | `NULL` | — |
| `pickup_address` | `TEXT` | YES | `NULL` | — |
| `trial_required` | `BOOLEAN` | NO | `false` | — |
| `preferred_instructor_gender` | `VARCHAR(20)` | YES | `NULL` | CHECK `IS NULL OR IN ('MALE', 'FEMALE', 'ANY')` |
| `notes` | `TEXT` | YES | `NULL` | — |
| `status` | `VARCHAR(20)` | NO | `'NEW'` | INDEX, CHECK `status IN ('NEW', 'CONTACTED', 'TRIAL_BOOKED', 'CONVERTED', 'LOST')` |
| `created_at` | `TIMESTAMPTZ` | NO | UTC now | INDEX (`ix_enquiries_created_at`) |
| `updated_at` | `TIMESTAMPTZ` | NO | UTC now | — |

### 3. `learners`

Stores registered learners created either via direct registration or atomic enquiry conversion. Learners are deactivated rather than permanently deleted.

| Column | Type | Nullable | Default | Constraints / Indexes |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | NO | `uuid4()` | PRIMARY KEY |
| `enquiry_id` | `UUID` | YES | `NULL` | UNIQUE INDEX, FK → `enquiries.id` (`ON DELETE RESTRICT`) |
| `full_name` | `VARCHAR(100)` | NO | — | INDEX (`ix_learners_full_name`) |
| `phone` | `VARCHAR(15)` | NO | — | INDEX (`ix_learners_phone`), **not unique** (family members may share) |
| `email` | `VARCHAR(255)` | YES | `NULL` | — |
| `date_of_birth` | `DATE` | YES | `NULL` | Validated in API (cannot be in future) |
| `address` | `TEXT` | YES | `NULL` | — |
| `preferred_vehicle` | `VARCHAR(20)` | NO | — | INDEX, CHECK `preferred_vehicle IN ('CAR', 'SCOOTER')` |
| `preferred_time` | `TIME` | YES | `NULL` | — |
| `pickup_address` | `TEXT` | YES | `NULL` | — |
| `has_learner_licence` | `BOOLEAN` | NO | `false` | — |
| `preferred_instructor_gender` | `VARCHAR(20)` | YES | `NULL` | CHECK `IS NULL OR IN ('MALE', 'FEMALE', 'ANY')` |
| `status` | `VARCHAR(20)` | NO | `'ACTIVE'` | INDEX, CHECK `status IN ('ACTIVE', 'INACTIVE')` |
| `notes` | `TEXT` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | UTC now | INDEX (`ix_learners_created_at`) |
| `updated_at` | `TIMESTAMPTZ` | NO | UTC now | — |

---

## Relationships

- `enquiries (1) ──── (0..1) learners` via `learners.enquiry_id`
  - Nullable because learners may register directly.
  - Unique so one enquiry can never produce multiple learner records.
  - `ON DELETE RESTRICT` protects historical enquiry records.

## Shared Value Sets for Future Modules

- `vehicle_type`: `'CAR'`, `'SCOOTER'`
- `preferred_instructor_gender`: `'MALE'`, `'FEMALE'`, `'ANY'`
- Expected future tables: `instructors`, `vehicles` (no cross-module FKs exist in Phase 1).

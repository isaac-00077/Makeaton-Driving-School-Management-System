# FirstGear — Driving School Management System

Modular Driving School Management System built for **FirstGear** (Pune, India) — handling ~120 new learners/month, 12 dual-control cars, 6 scooters, and 10 instructors.

This repository includes **Rounds 1, 2 & 3**:
- Administrator authentication (Argon2 + JWT)
- Enquiry management & atomic enquiry-to-learner conversion (`SELECT ... FOR UPDATE`)
- Learner, Instructor, and Vehicle management
- Course catalogue, Enrollment management & Lesson Credit Ledger
- Lesson Scheduling (PostgreSQL `btree_gist` exclusion constraints)
- **Round 3 — Lesson Progress & Skill Assessments** (skills catalogue, ratings, readiness, theory/simulator sessions)
- **Round 3 — Document Management & Electronic Signature Capture** (private uploads, magic-byte validation, canvas signature pad)
- **Round 3 — Theory Learning & Mock Tests** (32 seeded MCQs with inline SVG road signs, timed snapshot exams)
- **Round 3 — Licence & RTO Management** (workflow tracking, LL eligibility math, bidirectional RTO test conflicts, government fees)
- Responsive React + JavaScript administrator dashboard

> See [docs/ROUND3_TRAINING_LICENCE.md](docs/ROUND3_TRAINING_LICENCE.md) for the complete Round 3 architecture, seeds, endpoints, and security notes.

---

## Technology Stack

**Backend**
- Python 3.12, FastAPI, Uvicorn
- PostgreSQL 16, SQLAlchemy 2.x (sync), Psycopg 3, Alembic
- Pydantic v2, Pydantic Settings, `python-dotenv`, `email-validator`
- PyJWT, `pwdlib` (Argon2)
- Pytest, HTTPX

**Frontend**
- React 19, JavaScript (ES Modules), Vite 6
- Tailwind CSS v4
- React Router, Axios, TanStack React Query
- React Hook Form, Zod, Lucide React, Sonner

---

## Project Structure

```text
.
├── .env                  # Local secrets (gitignored)
├── .env.example          # Safe configuration template
├── .gitignore
├── requirements.txt
├── README.md
├── backend/
│   ├── alembic.ini
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── core/         # constants, security, dependencies, exceptions, validators
│   │   └── modules/
│   │       ├── auth/
│   │       ├── enquiries/
│   │       ├── learners/
│   │       ├── instructors/
│   │       └── vehicles/
│   ├── scripts/
│   │   └── seed_admin.py
│   └── tests/
│       ├── conftest.py
│       ├── test_auth.py
│       ├── test_enquiries.py
│       ├── test_learners.py
│       ├── test_conversion.py
│       ├── test_instructors.py
│       └── test_vehicles.py
├── frontend/
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   ├── jsconfig.json
│   ├── vite.config.js
│   └── src/
│       ├── components/
│       ├── context/
│       ├── hooks/
│       ├── layouts/
│       ├── pages/
│       ├── services/
│       └── utils/
└── docs/
    ├── ARCHITECTURE.md
    ├── DATABASE_SCHEMA.md
    ├── API_CONTRACT.md
    └── INTEGRATION_GUIDE.md
```

---

## Installation & Environment Configuration

### 1. Backend dependencies (existing `.venv`)
```bash
.venv/bin/pip install -r requirements.txt
```

### 2. Frontend dependencies
```bash
cd frontend
npm install
```

### 3. Environment variables
Copy `.env.example` to `.env` if setting up a fresh machine (do **not** overwrite existing credentials):
```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=firstgear_db
DB_USER=firstgear_user
DB_PASSWORD=your_password
JWT_SECRET_KEY=<generated automatically by seed_admin.py if missing>
ACCESS_TOKEN_EXPIRE_MINUTES=60
ADMIN_NAME=FirstGear Admin
ADMIN_EMAIL=admin@firstgear.in
ADMIN_PASSWORD=your_strong_admin_password
FRONTEND_URL=http://localhost:5173
TEST_DATABASE_URL=postgresql+psycopg://firstgear_user:your_password@localhost:5432/firstgear_test_db
```

Frontend configuration lives in `frontend/.env`:
```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```
Never put backend secrets in `VITE_`-prefixed variables.

---

## Database Setup & Alembic Migrations

The PostgreSQL database `firstgear_db` must already exist. From the repository root:

```bash
# Check current revision
.venv/bin/alembic -c backend/alembic.ini current

# Apply all migrations
.venv/bin/alembic -c backend/alembic.ini upgrade head

# Create a new migration after adding/updating models
.venv/bin/alembic -c backend/alembic.ini revision --autogenerate -m "describe_change"
```

You can also run `../.venv/bin/alembic current` or `../.venv/bin/alembic upgrade head` from inside `backend/`.

---

## Administrator Account Setup

Run the idempotent seed script from the repository root:

```bash
.venv/bin/python -m backend.scripts.seed_admin
```

- Automatically generates and saves `JWT_SECRET_KEY` in `.env` if missing (without modifying existing DB credentials).
- Reads `ADMIN_NAME` / `ADMIN_EMAIL` from `.env` (or prompts interactively).
- Reads `ADMIN_PASSWORD` from environment or secure hidden terminal prompt.
- Never prints passwords or hashes, and never resets an existing admin's password.
- Public admin registration is intentionally disabled.

---

## Running the Application

### Start Backend (from repository root)
```bash
.venv/bin/uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8000
```

### Start Frontend (separate terminal)
```bash
cd frontend
npm run dev
```

### Key URLs
- **Frontend**: `http://localhost:5173`
- **Backend API Root**: `http://localhost:8000`
- **Swagger UI**: `http://localhost:8000/docs`
- **Health Check**: `http://localhost:8000/health`
- **Database Health Check**: `http://localhost:8000/health/db`

To test protected routes in Swagger UI:
1. Call `POST /api/v1/auth/login` with your admin email and password.
2. Copy the returned `access_token`.
3. Click **Authorize** in Swagger UI and paste the token.

---

## Testing & Verification

### Create a dedicated test database (required once for DB tests)
Never run automated tests against `firstgear_db`. Create a separate test database:

```bash
sudo -u postgres createdb -O firstgear_user firstgear_test_db
```
Then set `TEST_DATABASE_URL` in `.env` (or shell env):
```env
TEST_DATABASE_URL=postgresql+psycopg://firstgear_user:<password>@localhost:5432/firstgear_test_db
```

### Run backend tests
```bash
.venv/bin/pytest backend/tests -v
```
If `TEST_DATABASE_URL` is not configured or unreachable, database-dependent tests are safely skipped rather than running against `firstgear_db`.

### Run frontend production build
```bash
cd frontend
npm run build
```

---

## pgAdmin 4 Verification

1. Connect pgAdmin 4 to your local PostgreSQL server (`localhost:5432`).
2. Navigate to **Databases → `firstgear_db` → Schemas → `public` → Tables**.
3. Confirm tables exist: `alembic_version`, `users`, `enquiries`, `learners`, `instructors`, `vehicles`.
4. Query data safely:
   ```sql
   SELECT id, full_name, email, role, is_active, created_at FROM users;
   SELECT id, full_name, phone, source, interested_vehicle, status, created_at FROM enquiries ORDER BY created_at DESC;
   SELECT id, enquiry_id, full_name, phone, preferred_vehicle, status, created_at FROM learners ORDER BY created_at DESC;
   ```

---

## Known Limitations (Phase 1)

- **In-memory JWT storage**: Refreshing the browser logs the administrator out because the token is intentionally kept in memory rather than `localStorage`.
- **Client-side logout**: Signing out clears frontend state and query cache; it does not revoke an already-issued JWT server-side before its expiry (`ACCESS_TOKEN_EXPIRE_MINUTES`).
- **Single role**: Only `ADMIN` accounts exist in Phase 1. Learners and instructors do not log in yet.
- **Unimplemented future modules**: Instructors, Vehicles, Courses, Lesson Scheduling, Licence Processing, Payments, and Reporting are planned for subsequent phases.
- **Trial booking**: `TRIAL_BOOKED` is tracked as an enquiry status only; scheduling is not yet built.

---

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Modular architecture, request flow, auth & timezone strategy.
- [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) — Tables, columns, constraints, indexes, and relationships.
- [docs/API_CONTRACT.md](docs/API_CONTRACT.md) — Endpoints, payloads, pagination, and error codes.
- [docs/INTEGRATION_GUIDE.md](docs/INTEGRATION_GUIDE.md) — Step-by-step guide for integrating Instructor and Vehicle Management modules.

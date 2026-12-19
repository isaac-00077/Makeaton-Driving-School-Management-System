# FirstGear — Integration Guide (Instructors & Vehicles)

This guide is for integrating the independently developed **Instructor Management** and **Vehicle Management** modules into the shared FirstGear modular monolith.

## Target Locations

```text
backend/app/modules/
├── auth/          (existing)
├── enquiries/     (existing)
├── learners/      (existing)
├── instructors/   (integrate here)
└── vehicles/      (integrate here)
```

Expected table names: `instructors`, `vehicles`  
Expected API prefixes: `/api/v1/instructors`, `/api/v1/vehicles`

---

## Step-by-Step Backend Integration

### 1. Copy module folders
Move each module into:
- `backend/app/modules/instructors/` (`__init__.py`, `models.py`, `schemas.py`, `service.py`, `router.py`)
- `backend/app/modules/vehicles/` (`__init__.py`, `models.py`, `schemas.py`, `service.py`, `router.py`)

### 2. Reuse the shared SQLAlchemy Base and timestamps
Do **not** declare a second `DeclarativeBase` or second `create_engine()`.

```python
import uuid
from sqlalchemy import CheckConstraint, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.database import Base, TimestampMixin
from backend.app.core.constants import VehicleType  # CAR | SCOOTER
```

### 3. Reconcile models with shared database conventions
Before generating migrations, confirm:
- Table names are lowercase plural `snake_case`: `instructors`, `vehicles`.
- Primary keys and foreign keys use `UUID` (`Uuid(as_uuid=True)` with `default=uuid.uuid4`).
- Timestamps use `TimestampMixin` (UTC `TIMESTAMPTZ`).
- Vehicle type values strictly match `CAR` and `SCOOTER` (use `VARCHAR(20)` + `CHECK` constraint rather than PostgreSQL native `ENUM`).
- Any monetary field (e.g., maintenance cost, salary) uses `NUMERIC`, not `FLOAT`.
- Do not add `NOT NULL` foreign keys pointing to empty tables during initial merge.

### 4. Reuse shared database session and configuration
- Inject database sessions via `Depends(get_db)` from `backend.app.database`.
- Read any config values from `settings` in `backend.app.config`.
- Raise domain errors from `backend.app.core.exceptions` (`NotFoundError`, `ConflictError`, `BadRequestError`).

### 5. Protect all routes with `require_admin`
```python
from typing import Annotated
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.app.core.dependencies import require_admin
from backend.app.database import get_db
from backend.app.modules.auth.models import User

router = APIRouter(prefix="/instructors", tags=["Instructors"])

@router.get("")
def list_instructors(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_admin)],
):
    ...
```

### 6. Register models in Alembic
Open `backend/alembic/env.py` and uncomment:
```python
from backend.app.modules.instructors import models as instructors_models  # noqa: F401
from backend.app.modules.vehicles import models as vehicles_models  # noqa: F401
```

### 7. Register routers in `backend/app/main.py`
Open `backend/app/main.py` and uncomment:
```python
from backend.app.modules.instructors.router import router as instructors_router
from backend.app.modules.vehicles.router import router as vehicles_router

app.include_router(instructors_router, prefix=settings.api_v1_prefix)
app.include_router(vehicles_router, prefix=settings.api_v1_prefix)
```

### 8. Generate and apply Alembic migrations safely
Never drop or recreate `firstgear_db` or run destructive resets.

From the repository root:
```bash
.venv/bin/alembic -c backend/alembic.ini revision --autogenerate -m "add_instructors_and_vehicles"
# ALWAYS review the generated file under backend/alembic/versions/ before upgrading!
.venv/bin/alembic -c backend/alembic.ini upgrade head
```

> **Note on local databases**: Records from the second developer's separate local PostgreSQL database do **not** transfer through Git. After merging and applying migrations to `firstgear_db`, insert/re-seed instructor and vehicle records separately (e.g., via a dedicated idempotent seed script or pgAdmin/API).

---

## Step-by-Step Frontend Integration

### 9. Add module pages & service files
- `frontend/src/services/instructors.js` and `frontend/src/services/vehicles.js` — reuse the shared Axios client from `frontend/src/services/api.js` (it automatically attaches the Bearer JWT and handles `401` redirects).
- `frontend/src/pages/instructors/` and `frontend/src/pages/vehicles/` — follow the existing table, filter bar, modal, badge, and empty-state patterns.

### 10. Register routes and enable sidebar items
- In `frontend/src/App.jsx`, add `<Route path="/instructors" ... />` and `<Route path="/vehicles" ... />` inside the protected `<DashboardLayout />` route group.
- In `frontend/src/layouts/DashboardLayout.jsx`, flip `Instructors` and `Vehicles` from `disabled: true` (`Soon`) to enabled links pointing at `/instructors` and `/vehicles`.

### 11. Run integration & regression checks
1. Confirm `GET /health/db` returns `200`.
2. Confirm `alembic current` matches the new head revision and `users`, `enquiries`, `learners` data is untouched.
3. Add pytest files `backend/tests/test_instructors.py` and `backend/tests/test_vehicles.py` using the shared `client` and `auth_headers` fixtures (against `TEST_DATABASE_URL`, never `firstgear_db`).
4. Run:
   ```bash
   .venv/bin/pytest backend/tests
   cd frontend && npm run build
   ```
5. Verify login, enquiry conversion, learner profile, instructors, and vehicles end-to-end in the browser and Swagger UI (`/docs`).

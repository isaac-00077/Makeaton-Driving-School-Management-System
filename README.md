# FirstGear — Driving School Management System

Modular monolith built with **FastAPI + PostgreSQL + SQLAlchemy + Pydantic + Alembic**.

Currently implemented: **Module 2 — Instructor & Vehicle Management**.

## Folder Structure

```
backend/
├── alembic/
│   ├── env.py
│   └── versions/
│       └── 001_create_instructors_and_vehicles.py
├── alembic.ini
├── app/
│   ├── config.py          # DATABASE_URL, TIMEZONE (Asia/Kolkata), API_PREFIX
│   ├── database.py        # Shared SQLAlchemy engine, Base, and get_db()
│   ├── main.py            # FastAPI app + router registration
│   └── modules/
│       ├── instructors/   # models.py, schemas.py, service.py, router.py
│       └── vehicles/      # models.py, schemas.py, service.py, router.py
├── .env.example
└── requirements.txt
```

## Quick Start (Local)

```bash
# 1. Create the PostgreSQL database (first time only)
createdb firstgear_resources

# 2. Apply migrations
.venv/bin/python -m alembic -c backend/alembic.ini upgrade head

# 3. Start the API server (using port 8001 if 8000 is busy)
.venv/bin/uvicorn --app-dir backend app.main:app --host 127.0.0.1 --port 8001 --reload
```

Open Swagger UI at: `http://127.0.0.1:8001/docs`

## Module 2 API Endpoints

- `POST   /api/v1/instructors`
- `GET    /api/v1/instructors` (optional query filters: `?status=AVAILABLE&vehicle_qualification=CAR`)
- `GET    /api/v1/instructors/{instructor_id}`
- `PATCH  /api/v1/instructors/{instructor_id}`
- `POST   /api/v1/vehicles`
- `GET    /api/v1/vehicles` (optional query filters: `?status=AVAILABLE&vehicle_type=CAR`)
- `GET    /api/v1/vehicles/{vehicle_id}`
- `PATCH  /api/v1/vehicles/{vehicle_id}`

## Integration Notes for Teammate (Modules 1 & 3)

1. Inherit all SQLAlchemy models from `app.database.Base`.
2. Reuse `app.database.get_db` in your routers with `Depends(get_db)`.
3. Register your routers in `backend/app/main.py` with `prefix=API_PREFIX` (`/api/v1`).
4. Import your models in `backend/alembic/env.py` and chain your migration `down_revision` on top of the latest revision (avoid two Alembic heads).
5. Foreign keys for Module 4 (`lessons`):
   - `instructors.id` (`UUID`)
   - `vehicles.id` (`UUID`)

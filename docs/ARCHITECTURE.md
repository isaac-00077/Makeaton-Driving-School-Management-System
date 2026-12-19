# FirstGear — System Architecture

## Overview

FirstGear is a modular monolithic Driving School Management System built for a driving school in Pune, India (handling ~120 new learners/month, 12 dual-control cars, 6 scooters, and 10 instructors).

Phase 1 delivers:
- **Administrator Authentication** (`auth`)
- **Enquiry Management** (`enquiries`)
- **Learner Management** (`learners`)
- **Administrator Dashboard** (React + JavaScript + Vite + Tailwind CSS)
- **Shared Application Infrastructure** (config, DB session, security, error handling, Alembic migrations)

Instructor Management (`instructors`) and Vehicle Management (`vehicles`) are being built independently by another developer and will be integrated into this same FastAPI + PostgreSQL + React codebase after Phase 1.

## Architecture Style

```text
┌────────────────────────────────────────────────────────────────┐
│                     React SPA (Vite + JS)                      │
│   Login · Dashboard · Enquiries · Learners · Shared Layout     │
│      Axios API Client  ·  TanStack React Query  ·  Zod         │
└───────────────────────────────┬────────────────────────────────┘
                                │ HTTPS/HTTP JSON + Bearer JWT
                                ▼
┌────────────────────────────────────────────────────────────────┐
│                   FastAPI Modular Monolith                     │
│  CORS · Exception Handlers · HTTPBearer JWT Auth Dependency    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │  auth module │  │  enquiries   │  │   learners   │          │
│  │ router/svc/  │  │ router/svc/  │  │ router/svc/  │          │
│  │ schemas/mdl  │  │ schemas/mdl  │  │ schemas/mdl  │          │
│  └──────────────┘  └──────┬───────┘  └──────▲───────┘          │
│                           │ Atomic Tx       │                  │
│                           └─────────────────┘                  │
│  Future drop-in:  instructors/ · vehicles/                     │
├────────────────────────────────────────────────────────────────┤
│      Shared SQLAlchemy 2.x Declarative Base & Session          │
│        Pydantic Settings (root .env) · Alembic                 │
└───────────────────────────────┬────────────────────────────────┘
                                │ Psycopg 3 (sync)
                                ▼
┌────────────────────────────────────────────────────────────────┐
│                 PostgreSQL (firstgear_db)                      │
│        Tables: users · enquiries · learners                    │
│        Managed strictly via Alembic migrations                 │
└────────────────────────────────────────────────────────────────┘
```

## Module Pattern

Each backend business module under `backend/app/modules/<name>/` follows a strict four-file pattern:

| File | Responsibility |
| --- | --- |
| `models.py` | SQLAlchemy 2.x ORM model inheriting from shared `Base` and `TimestampMixin` |
| `schemas.py` | Pydantic v2 request/response schemas (separate create, update, response) |
| `service.py` | Business logic, database transactions, row locking, domain validation |
| `router.py` | Thin FastAPI route definitions delegating work to `service.py` |

## Request Flow

1. Client sends HTTP request to `/api/v1/<resource>` with `Authorization: Bearer <jwt>`.
2. FastAPI CORS middleware validates origin against `FRONTEND_URL`.
3. Route dependency `require_admin` runs `get_current_user`:
   - Validates Bearer scheme, JWT signature, expiration, subject UUID, and required claims.
   - Loads user from PostgreSQL and verifies `is_active == True`.
   - Verifies `role == "ADMIN"`.
4. Pydantic v2 validates request body / query parameters (returning `422` on errors).
5. Thin router calls service function with SQLAlchemy `Session` from `get_db`.
6. Domain exceptions (`AppError` subclasses) and SQLAlchemy errors are translated into clean JSON responses without leaking SQL, stack traces, or secrets.

## Authentication & Logout Design

- Passwords are hashed with **Argon2** via `pwdlib`.
- Access tokens are signed **JWT**s (`HS256`, configurable lifetime defaulting to 60 minutes) containing `sub`, `role`, `type`, `iat`, `nbf`, and `exp`.
- The React frontend keeps the access token **in memory** inside `AuthContext` so tokens are not exposed to `localStorage`/`sessionStorage` persistence across browser sessions.
  - **Trade-off**: Refreshing the browser tab logs the user out and requires signing in again.
  - **Logout limitation**: Client-side logout clears authentication state in the browser. It does **not** revoke an already issued JWT on the server before its `exp` timestamp. Server-side revocation (e.g., token blocklist or short-lived access + rotating refresh tokens) can be introduced in a future phase if required.

## Timezone Strategy

- PostgreSQL stores all `created_at` and `updated_at` timestamps as `TIMESTAMPTZ` in **UTC**.
- Daily preferred lesson times use PostgreSQL `TIME` (time-of-day without timezone).
- The React frontend formats timestamps in **`Asia/Kolkata` (IST)**.

## Frontend Architecture

- `src/services/api.js`: Centralized Axios instance configured via `VITE_API_BASE_URL`, attaching the Bearer token and triggering automatic logout on HTTP `401`.
- `src/context/AuthContext.jsx`: In-memory JWT and user profile state, login, logout, and auth guard support.
- `src/layouts/DashboardLayout.jsx`: Collapsible dark navy sidebar, breadcrumbs, page header, profile bar, and clearly disabled future module links (`Instructors`, `Vehicles`, `Courses`, `Scheduling`, `Licence Management`, `Payments`, `Reports`).
- `src/pages/`: Real API-backed `Login`, `Dashboard`, `EnquiriesList`, `LearnersList`, and `LearnerProfile` pages.
- TanStack React Query manages server state, caching, loading/error states, and cross-module cache invalidation (e.g., converting an enquiry invalidates enquiries, learners, and dashboard summary queries).

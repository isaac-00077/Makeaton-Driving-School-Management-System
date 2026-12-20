# FirstGear — Role-Based 3D Experience Documentation

**Branch:** `feature/3d-experience`  
**Stack:** React 19 (JSX) · Three.js · React Three Fiber v9 · Drei v10 · Framer Motion · Tailwind CSS v4 · FastAPI · PostgreSQL 16

---

## 1. Visual Identity & Design System
- Palette: Midnight Navy (`#07111F`), Deep Slate (`#111C2E`), Electric Blue (`#3478F6`), Cyan Accent (`#39D5FF`), Warm Amber (`#FFB547`), Success Green (`#22C55E`), Light Background (`#F5F7FB`).
- Typography: **Space Grotesk** (display headings & KPI numbers) + **Inter** (UI & body text).
- Accessibility: `prefers-reduced-motion` global override, visible `:focus-visible` outlines, HTML alternatives to every 3D interaction, WebGL error boundary + CSS fallback (`fg-road-fallback`).

---

## 2. Three.js Procedural Architecture (Zero External Paid Assets)
All 3D objects are procedurally authored in Three.js — **zero** copyrighted car models or unstable external GLB URLs at runtime. Every scene is lazy-loaded via `React.lazy` + `Suspense` so admin data pages do not load the Three.js bundle.

| Scene Component | Used On | Features |
| --- | --- | --- |
| `FirstGearCityScene.jsx` | Public Landing (`/`) | Miniature driving city, curved & straight roads, zebra crossing, cycling traffic signal (green/amber/red), animated cars & scooters braking at red lights, walking pedestrians, Driving School building, Garage, Practice Zone with cones, Day/Night toggle, Skip Intro, interactive hotspots + HTML buttons, quality tiers (`high`/`balanced`/`low`/`fallback`). |
| `LoginRoadScene.jsx` | Desktop Login (`/login`) | Sleek animated night highway with glowing edges, moving dashes, streetlight arches, and cruising stylized car. Disabled on `<1024px` mobile viewports for instant auth speed. |
| `JourneyRoadmapScene.jsx` | Learner Portal (`/portal/learner`) | Stylized **car** (for CAR courses) or **scooter** (for SCOOTER courses) advancing along a winding road through real PostgreSQL milestones. Paired with an accessible `<ol>` milestone checklist. |

> **Conceptual Visualization Disclaimer:** FirstGear City is a conceptual miniature representation of school operations and does NOT imply live GPS tracking of vehicles.

---

## 3. Existing Profile Linking & RBAC
- Existing PostgreSQL learners and instructors are **never duplicated** or overwritten.
- Admin UI (`/users`): shows **Unlinked Existing Profiles** with one-click **Create Login** buttons prefilling name/email and linking exact `learner_id` / `instructor_id`.
- CLI provisioning script:
  ```bash
  # Safe read-only dry run:
  .venv/bin/python -m backend.scripts.provision_existing_users --dry-run

  # Explicitly create accounts with unique cryptographically generated one-time passwords:
  .venv/bin/python -m backend.scripts.provision_existing_users --apply --limit 2
  ```
- Role-based routing after backend-authenticated login:
  - `ADMIN` → `/admin` (FirstGear Command Centre)
  - `LEARNER` → `/portal/learner` (My Driving Journey)
  - `INSTRUCTOR` → `/portal/instructor` (Instructor Cockpit)
  - `PARENT` → `/portal/parent` (Parent Progress Monitor — read-only, no ID docs/signatures)

---

## 4. Public vs Protected Endpoints
- **Public:** `GET /`, `GET /health`, `GET /health/db`, `GET /api/v1/public/courses` (non-sensitive active course catalogue only).
- **Protected (`require_admin`):** `GET /api/v1/auth/unlinked-profiles`, all admin CRUD/analytics/payroll/fleet/user endpoints.
- **Role-scoped:** `/api/v1/portal/learner/*`, `/api/v1/portal/instructor/*`, `/api/v1/portal/parent/*`.

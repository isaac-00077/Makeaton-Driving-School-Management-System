# FirstGear — API Contract (Phase 1)

Base URL (local development): `http://localhost:8000`  
Business API Prefix: `/api/v1`  
Interactive Swagger Docs: `http://localhost:8000/docs`

## Authentication

All `/api/v1/*` endpoints except `POST /api/v1/auth/login` require an administrator JWT Bearer token:

```http
Authorization: Bearer <access_token>
```

## Standard Error Format

```json
{
  "detail": "Human-readable message",
  "code": "CONFLICT"
}
```

Validation errors (`422`) additionally include an `errors` array:

```json
{
  "detail": "Request validation failed.",
  "code": "VALIDATION_ERROR",
  "errors": [
    { "field": "body.email", "message": "value is not a valid email address", "type": "value_error" }
  ]
}
```

## Standard HTTP Status Codes

- `200 OK` — Successful read or update
- `201 Created` — Resource created or enquiry converted
- `401 Unauthorized` — Missing/invalid/expired token or invalid credentials
- `403 Forbidden` — Authenticated user lacks `ADMIN` role
- `404 Not Found` — Resource does not exist
- `409 Conflict` — Business rule conflict (duplicate conversion, invalid status transition, LOST conversion)
- `422 Unprocessable Entity` — Request payload or query validation failure
- `500 Internal Server Error` — Safe generic error without SQL/stack traces
- `503 Service Unavailable` — Database unavailable (`/health/db`)

## Pagination Format

```json
{
  "items": [],
  "total": 42,
  "page": 1,
  "page_size": 20
}
```

---

## System Endpoints (Public)

### `GET /`
Returns application name, version, status, and docs path.

### `GET /health`
Returns `{ "status": "ok" }`.

### `GET /health/db`
Runs `SELECT 1` against PostgreSQL. Returns `200` `{ "status": "ok", "database": "connected" }` or `503`.

---

## Authentication Endpoints

### `POST /api/v1/auth/login` (Public)
Request:
```json
{
  "email": "admin@firstgear.in",
  "password": "your-password"
}
```
Response `200`:
```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "expires_in": 3600,
  "user": {
    "id": "uuid",
    "full_name": "FirstGear Admin",
    "email": "admin@firstgear.in",
    "role": "ADMIN",
    "is_active": true,
    "created_at": "2026-12-19T16:00:00Z",
    "updated_at": "2026-12-19T16:00:00Z"
  }
}
```

### `GET /api/v1/auth/me` (Protected)
Returns the authenticated `UserResponse` (never contains `password_hash`).

---

## Dashboard Endpoints

### `GET /api/v1/dashboard/summary` (Admin)
Response `200`:
```json
{
  "total_enquiries": 10,
  "new_enquiries": 4,
  "contacted_enquiries": 2,
  "trial_booked_enquiries": 1,
  "converted_enquiries": 2,
  "lost_enquiries": 1,
  "total_learners": 3,
  "active_learners": 2,
  "inactive_learners": 1,
  "conversion_rate": 20.0
}
```

---

## Enquiry Endpoints (Admin)

Allowed values:
- `source`: `PHONE` | `WHATSAPP` | `WALK_IN`
- `interested_vehicle`: `CAR` | `SCOOTER`
- `preferred_instructor_gender`: `MALE` | `FEMALE` | `ANY` | `null`
- `status`: `NEW` | `CONTACTED` | `TRIAL_BOOKED` | `CONVERTED` | `LOST`

### `POST /api/v1/enquiries`
Creates a new enquiry (always initialized with `status: "NEW"`). Returns `201`.

Request:
```json
{
  "full_name": "Aarav Deshmukh",
  "phone": "9876543210",
  "email": "aarav@example.com",
  "source": "WHATSAPP",
  "interested_vehicle": "CAR",
  "has_learner_licence": false,
  "preferred_time": "07:30:00",
  "pickup_address": "Kothrud, Pune",
  "trial_required": true,
  "preferred_instructor_gender": "MALE",
  "notes": "Morning batch preferred"
}
```

### `GET /api/v1/enquiries`
Query params: `search`, `status`, `source`, `vehicle_type`, `page` (default `1`), `page_size` (default `20`, max `100`).  
Returns `200` paginated list of `EnquiryResponse` (includes `learner_id` if converted).

### `GET /api/v1/enquiries/{enquiry_id}`
Returns `200` `EnquiryResponse` or `404`.

### `PATCH /api/v1/enquiries/{enquiry_id}`
Partial update of enquiry fields and valid status transitions.
- Setting `status: "CONVERTED"` returns `409` (use `/convert`).
- Modifying status of an already `CONVERTED` enquiry returns `409`.
- `LOST` enquiries can be reopened to `NEW` or `CONTACTED`.

### `POST /api/v1/enquiries/{enquiry_id}/convert`
Atomically converts an enquiry into an `ACTIVE` learner inside a single row-locked transaction (`SELECT ... FOR UPDATE`).
- Returns `201` with the created `LearnerResponse` (including nested `enquiry`).
- Returns `404` if enquiry does not exist.
- Returns `409` if already `CONVERTED`, already linked to a learner, or status is `LOST`.

---

## Learner Endpoints (Admin)

Allowed values:
- `preferred_vehicle`: `CAR` | `SCOOTER`
- `preferred_instructor_gender`: `MALE` | `FEMALE` | `ANY` | `null`
- `status`: `ACTIVE` | `INACTIVE`

### `POST /api/v1/learners`
Direct learner registration (`enquiry_id` is forbidden in the payload — rejected with `422`). Returns `201`.

### `GET /api/v1/learners`
Query params: `search`, `status`, `vehicle_type`, `page` (default `1`), `page_size` (default `20`, max `100`).  
Returns `200` paginated list of `LearnerResponse`.

### `GET /api/v1/learners/{learner_id}`
Returns `200` `LearnerResponse` including original `enquiry` summary when linked, or `404`.

### `PATCH /api/v1/learners/{learner_id}`
Partial update of learner profile fields. Returns `200` or `404`.

### `PATCH /api/v1/learners/{learner_id}/deactivate`
Sets learner status to `INACTIVE`. Returns `200` or `404`.

### `PATCH /api/v1/learners/{learner_id}/reactivate`
Sets learner status to `ACTIVE`. Returns `200` or `404`.

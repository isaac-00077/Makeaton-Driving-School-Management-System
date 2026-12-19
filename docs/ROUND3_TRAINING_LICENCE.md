# FirstGear — Round 3: Complete Training & Licence Management

**Branch:** `feature/training-licence`  
**Alembic Revision:** `91c3812e7d6e` (single head, depends on `round2_lessons`)

---

## 1. Scope Implemented

Round 3 extends FirstGear into a full training, compliance, theory practice, and internal licence/RTO management platform without introducing microservices, a second database, or TypeScript in the frontend.

1. **Lesson Progress & Skill Assessment** (`backend/app/modules/progress/`)
2. **Document Management & Electronic Signature Capture** (`backend/app/modules/documents/`)
3. **Theory Learning & Mock Tests** (`backend/app/modules/theory/`)
4. **Licence & RTO Management** (`backend/app/modules/licences/`)
5. **Bidirectional conflict checking** between practical lessons and RTO driving test appointments (`backend/app/modules/scheduling/service.py` ↔ `licences/service.py`)

### Explicitly Out of Scope
- Full billing, GST invoicing, and payment gateways
- Instructor payroll
- Advanced fleet maintenance
- Separate learner / instructor / parent login portals
- Live SMS / WhatsApp / email delivery
- Live government RTO / Parivahan API integration

---

## 2. Database Schema (20 New Additive Tables)

All tables use UUID primary/foreign keys, UTC `TIMESTAMPTZ`, `VARCHAR` + explicit SQL `CHECK` constraints (no native PG enums), and `NUMERIC(12,2)` for money.

### Progress & Skills (5 tables)
- `skills` — configurable catalogue (17 `CAR` + 11 `SCOOTER` seeded)
- `lesson_assessments` — one assessment per `COMPLETED` practical lesson; derives learner/instructor/enrollment from `lessons`
- `lesson_skill_ratings` — 1–5 skill ratings per assessment
- `learner_readiness` — explicit instructor-assessed readiness history (`NOT_ASSESSED`, `NEEDS_PRACTICE`, `ALMOST_READY`, `READY`), kept separate from legal RTO eligibility
- `training_sessions` — `THEORY` and `SIMULATOR` attendance tracking (never deducts practical credits)

### Documents & Signatures (3 tables)
- `learner_documents` — reusable learner-level document metadata (`storage_key` never exposed in API responses)
- `document_verification_history` — append-only audit trail for verification and replacements
- `learner_signatures` — immutable electronic signature captures with SHA-256 hash of agreed text

### Theory & Mock Tests (6 tables)
- `theory_questions` — 9 categories, vehicle applicability, difficulty, optional SVG sign key
- `theory_question_options` — MCQ options (exactly 1 correct option)
- `mock_tests` — configurable internal practice tests (`PRACTICE_15`, `SCOOTER_QUICK_10` seeded)
- `mock_test_attempts` — learner attempt header with server-side timer & scoring
- `mock_test_attempt_questions` — immutable question & option snapshots taken at start time
- `mock_test_answers` — saved learner selections

### Licence & RTO (6 tables)
- `licence_applications` — internal workflow (`DOCUMENTS_PENDING` → `CLOSED`), `service_mode` (`ASSISTED` vs `TRACKING_ONLY`) derived from course benefit flags
- `learner_licences` — issue date, `+30d` earliest test eligibility, `+6 calendar months` suggested expiry, official expiry override
- `driving_test_attempts` — RTO test bookings, vehicle override reason, reschedule/cancel/result, retest tracking
- `permanent_licences` — recorded separately from passing a driving test
- `licence_status_history` — immutable audit history of workflow transitions
- `government_fee_records` — RTO/government fees tracked separately from school course revenue

---

## 3. Configuration & Seed Scripts

New environment variables (documented in `.env.example`):
```env
UPLOAD_DIR=storage/uploads
MAX_UPLOAD_SIZE_BYTES=5242880
LL_MIN_TEST_DAYS=30
LL_VALIDITY_MONTHS=6
RTO_RETEST_WAIT_DAYS=0
```

Idempotent seed scripts (run from repo root):
```bash
.venv/bin/python -m backend.scripts.seed_skills   # 28 driving skills (17 CAR, 11 SCOOTER)
.venv/bin/python -m backend.scripts.seed_theory   # 32 practice MCQs + 2 mock test configs
```

---

## 4. Security & Integrity Controls

- **Documents:** Magic-byte sniffing (`%PDF-`, PNG, JPEG only), 5 MB configurable size cap, random UUID `storage_key` on disk outside public frontend directories, `0o600` file permissions, path-traversal defense (`resolve().relative_to()`), disk cleanup on DB rollback, `X-Content-Type-Options: nosniff` on download/preview, authenticated Bearer fetch only, `storage/` and `uploads/` gitignored.
- **Electronic Signatures:** Prototype canvas PNG capture with explicit consent confirmation and SHA-256 hash of agreement text. **Not** a legally certified digital signature (DSC) or government-verified identity proof.
- **Theory Mock Tests:** Question/option snapshots are immutable once an attempt starts. `AttemptQuestionPublic` never exposes `correct_option_id` or `explanation` before submission. Server enforces expiry timer and prevents duplicate submission. Questions and passing marks are **internal practice** content, not official RTO exams.
- **Licence Workflow:** Validated state transition table (`ALLOWED_TRANSITIONS`). Bidirectional conflict prevention ensures practical lessons and RTO test bookings cannot double-book the same instructor or vehicle. Passing a test does not auto-issue a permanent DL. Government fees are tracked separately from driving school revenue.
- **Credits:** Creating/editing assessments, logging theory/simulator sessions, taking mock tests, and booking RTO driving tests **never** consume practical lesson credits.

---

## 5. API Endpoints (all under `/api/v1`, protected by `require_admin`)

- **Progress:** `GET /skills`, `GET|POST|PATCH /lessons/{lesson_id}/assessment`, `GET /enrollments/{enrollment_id}/progress`, `GET /enrollments/{enrollment_id}/assessments`, `GET|POST /enrollments/{enrollment_id}/readiness`, `GET|POST /enrollments/{enrollment_id}/training-sessions`, `PATCH /training-sessions/{session_id}`
- **Documents:** `GET|POST /learners/{learner_id}/documents`, `GET /documents/{document_id}/download`, `GET /documents/{document_id}/preview`, `PATCH /documents/{document_id}/verification`, `POST /documents/{document_id}/replace`, `GET|POST /learners/{learner_id}/signatures`, `GET /signatures/{signature_id}/image`
- **Theory:** `GET|POST /theory/questions`, `PATCH /theory/questions/{question_id}`, `GET|POST /theory/tests`, `POST /theory/attempts/start`, `GET /theory/attempts/{attempt_id}`, `PUT /theory/attempts/{attempt_id}/answers`, `POST /theory/attempts/{attempt_id}/submit`, `GET /theory/attempts/{attempt_id}/results`, `GET /learners/{learner_id}/theory-attempts`
- **Licences:** `GET|POST /licence-applications`, `GET|PATCH /licence-applications/{application_id}`, `GET /licence-applications/{application_id}/eligibility`, `POST /licence-applications/{application_id}/learner-licence`, `GET /licence-applications/{application_id}/history`, `GET|POST /licence-applications/{application_id}/driving-tests`, `PATCH /driving-tests/{test_id}/reschedule`, `POST /driving-tests/{test_id}/cancel`, `POST /driving-tests/{test_id}/result`, `POST /licence-applications/{application_id}/permanent-licence`, `GET|POST /licence-applications/{application_id}/government-fees`

---

## 6. React Frontend Pages & Integrations

- `/progress` — `ProgressPage.jsx` + `AssessmentModal.jsx`
- `/documents` — `DocumentsPage.jsx` + `SignaturePad.jsx`
- `/theory` — `TheoryPage.jsx` + `RoadSignSvg.jsx`
- `/licences` & `/licences/:applicationId` — `LicencesPage.jsx`, `LicenceDetailPage.jsx`
- Integrations:
  - `Scheduling.jsx`: **Add / Edit Assessment** button on `COMPLETED` lessons
  - `LearnerProfilePage.jsx`: live **Training, Documents & Licence Status** summary card
  - `EnrollmentDetailPage.jsx`: **Progress & Readiness** and **Licence (Assisted)** links
  - `Dashboard.jsx`: live Round 3 **Training, Compliance & RTO** metrics bar

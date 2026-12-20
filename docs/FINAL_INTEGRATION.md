# FirstGear — Final Integration Documentation

**Branch:** `feature/final-integration`  
**Alembic Revision:** `e4a6f0ec3dfa` (single head, 46 total PostgreSQL tables)

---

## 1. Completed Modules (End-to-End)

- **P0 Core & Payments**
  - Existing Rounds 1–3 preserved intact (Auth, Enquiries, Conversion, Learners, Instructors, Vehicles, Courses, Enrollments, Credits, Scheduling, Progress & Skills, Documents & Signatures, Theory & Mock Tests, Licence & RTO).
  - **Payments & Billing** (`backend/app/modules/payments/`): Razorpay Test Mode order creation & HMAC-SHA256 verification (verifies remote `order_id`, `amount`, `currency`, `status`), installment support (50%/full/custom), manual offline payments (`CASH`, `UPI`, `CARD`, `BANK_TRANSFER`), immutable invoices & line-item snapshots, configurable GST (`EXCLUSIVE`/`INCLUSIVE`, default `0%`), downloadable ReportLab PDF invoices & receipts marked `DEMO / TEST MODE DOCUMENT`, partial/full refunds, discrepancy flagging, optional raw-body webhook handler, reconciliation refresh.
  - **Unified Multi-Role RBAC** (`backend/app/modules/auth/`, `backend/app/core/dependencies.py`): `ADMIN`, `LEARNER`, `INSTRUCTOR`, `PARENT` on existing `users` table + `parent_learner_links` table. Resource ownership enforced server-side (`assert_can_access_learner`, `assert_can_access_enrollment`, `_assert_own_lesson`).
  - **Learner, Instructor & Parent Portals** (`backend/app/modules/portals/`): Mobile-responsive `/portal/learner`, `/portal/instructor`, and read-only `/portal/parent` (no identity documents or signatures exposed to parents).
  - **Reports & Analytics** (`backend/app/modules/analytics/`): Live SQL-aggregated metrics separating Real/Manual collections, Razorpay Test Mode sandbox collections, and Government pass-through fees; Recharts visualizations on `/analytics`; formula-injection-safe CSV exports.

- **P1 Operations**
  - **Fleet Maintenance & Expenses** (`backend/app/modules/fleet/`): Maintenance CRUD + breakdown status updates, impacted upcoming lessons & replacement vehicle suggestions, vehicle compliance docs (`RC`, `INSURANCE`, `PUC`, `FITNESS`, `PERMIT`), unified operating expense ledger (maintenance costs synced once, zero double-counting), traffic fines with matching lesson candidates (never auto-charged).
  - **Instructor Payroll** (`backend/app/modules/payroll/`): Generated strictly from uncompensated `COMPLETED` lessons (`payroll_items.lesson_id` unique), snapshotted `hourly_rate`, `DRAFT → APPROVED → PAID`.
  - **In-App Notifications & Reminders** (`backend/app/modules/notifications/`): Persistent deduplicated notifications, unread bell in all layouts, idempotent `generate-reminders` endpoint covering upcoming lessons, LL expiries, RTO tests, vehicle doc expiries, and due maintenance.

---

## 2. Environment Variables (`.env`)

```env
PAYMENT_GATEWAY=razorpay
PAYMENT_MODE=test
PAYMENT_CURRENCY=INR
RAZORPAY_KEY_ID=rzp_test_replace_me
RAZORPAY_KEY_SECRET=replace_me
RAZORPAY_WEBHOOK_SECRET=replace_me_optional
```
- Only `rzp_test_` keys are accepted while `PAYMENT_MODE=test`.
- `RAZORPAY_KEY_SECRET` is never sent to the frontend or printed in logs.
- Optional webhook endpoint: `POST /api/v1/payments/webhooks/razorpay` (requires `RAZORPAY_WEBHOOK_SECRET` and a public HTTPS tunnel when testing locally).

---

## 3. Analytics Formulas

- **Enquiry Conversion Rate:** `converted_in_cohort / total_in_cohort * 100` (safe zero division).
- **First-Attempt RTO Pass Rate:** `first_attempts_PASSED / (first_attempts_PASSED + first_attempts_FAILED) * 100` (excludes scheduled, cancelled, absent).
- **Net Cash Surplus (Demo):** `(manual_collected [+ test_mode if toggled]) - refunds - operating_expenses - paid_payroll`. Distinct from formal accrued accounting profit.
- **Government Fees:** Strictly excluded from school revenue and course invoices.

---

## 4. Known Limitations

- **Webhook Delivery:** `RAZORPAY_WEBHOOK_SECRET` is not configured in local `.env` and localhost has no public HTTPS tunnel, so automated webhook delivery was not live-tested. Server-side verification + `/reconcile` refresh work directly against Razorpay's API.
- **Dedicated Test DB:** `firstgear_user` lacks `CREATEDB`, so DB-backed pytest fixtures safely skip unless `TEST_DATABASE_URL` points to a separate PostgreSQL DB.
- **External Messaging:** Notifications are persistent in-app PostgreSQL records (no paid SMS/WhatsApp/email gateway claimed).
- **Legal/Tax Disclaimer:** Invoices/receipts are demonstration documents with placeholder GSTIN (`DEMO-GSTIN-NOT-REGISTERED`). E-signatures are canvas PNG captures, not legally certified DSCs. Theory mock tests are internal practice items, not official RTO exams.

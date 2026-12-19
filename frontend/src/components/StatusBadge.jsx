import { Car, Bike } from 'lucide-react'

const ENQUIRY_STATUS_STYLES = {
  NEW: 'bg-blue-50 text-blue-700 border-blue-200',
  CONTACTED: 'bg-amber-50 text-amber-700 border-amber-200',
  TRIAL_BOOKED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  CONVERTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  LOST: 'bg-slate-100 text-slate-600 border-slate-200',
}

const ENQUIRY_STATUS_LABELS = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  TRIAL_BOOKED: 'Trial Booked',
  CONVERTED: 'Converted',
  LOST: 'Lost',
}

const SOURCE_LABELS = {
  PHONE: 'Phone',
  WHATSAPP: 'WhatsApp',
  WALK_IN: 'Walk-in',
}

const INSTRUCTOR_STATUS_STYLES = {
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ON_LEAVE: 'bg-amber-50 text-amber-700 border-amber-200',
  INACTIVE: 'bg-slate-100 text-slate-600 border-slate-200',
}

const INSTRUCTOR_STATUS_LABELS = {
  AVAILABLE: 'Available',
  ON_LEAVE: 'On Leave',
  INACTIVE: 'Inactive',
}

const VEHICLE_STATUS_STYLES = {
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  MAINTENANCE: 'bg-amber-50 text-amber-700 border-amber-200',
  BREAKDOWN: 'bg-red-50 text-red-700 border-red-200',
  INACTIVE: 'bg-slate-100 text-slate-600 border-slate-200',
}

const VEHICLE_STATUS_LABELS = {
  AVAILABLE: 'Available',
  MAINTENANCE: 'Maintenance',
  BREAKDOWN: 'Breakdown',
  INACTIVE: 'Inactive',
}

const QUALIFICATION_LABELS = {
  CAR: 'Car',
  SCOOTER: 'Scooter',
  BOTH: 'Car & Scooter',
}

export function EnquiryStatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${ENQUIRY_STATUS_STYLES[status]}`}
    >
      {ENQUIRY_STATUS_LABELS[status]}
    </span>
  )
}

export function LearnerStatusBadge({ status }) {
  const styles =
    status === 'ACTIVE'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : 'bg-slate-100 text-slate-600 border-slate-200'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${styles}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-400'
        }`}
      />
      {status === 'ACTIVE' ? 'Active' : 'Inactive'}
    </span>
  )
}

export function InstructorStatusBadge({ status }) {
  const dot =
    status === 'AVAILABLE'
      ? 'bg-emerald-500'
      : status === 'ON_LEAVE'
        ? 'bg-amber-500'
        : 'bg-slate-400'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${INSTRUCTOR_STATUS_STYLES[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {INSTRUCTOR_STATUS_LABELS[status] ?? status}
    </span>
  )
}

export function VehicleStatusBadge({ status }) {
  const dot =
    status === 'AVAILABLE'
      ? 'bg-emerald-500'
      : status === 'MAINTENANCE'
        ? 'bg-amber-500'
        : status === 'BREAKDOWN'
          ? 'bg-red-500'
          : 'bg-slate-400'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${VEHICLE_STATUS_STYLES[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {VEHICLE_STATUS_LABELS[status] ?? status}
    </span>
  )
}

export function QualificationBadge({ qualification }) {
  const styles =
    qualification === 'BOTH'
      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
      : qualification === 'CAR'
        ? 'bg-sky-50 text-sky-700 border-sky-200'
        : 'bg-violet-50 text-violet-700 border-violet-200'
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${styles}`}
    >
      {QUALIFICATION_LABELS[qualification] ?? qualification}
    </span>
  )
}

export function VehicleBadge({ vehicle }) {
  const isCar = vehicle === 'CAR'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${
        isCar
          ? 'bg-sky-50 text-sky-700 border-sky-200'
          : 'bg-violet-50 text-violet-700 border-violet-200'
      }`}
    >
      {isCar ? <Car className="h-3.5 w-3.5" /> : <Bike className="h-3.5 w-3.5" />}
      {isCar ? 'Car' : 'Scooter'}
    </span>
  )
}

export function SourceBadge({ source }) {
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      {SOURCE_LABELS[source]}
    </span>
  )
}

const ENROLLMENT_STATUS_STYLES = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-blue-50 text-blue-700 border-blue-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
}

const ENROLLMENT_STATUS_LABELS = {
  ACTIVE: 'Active',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

export function EnrollmentStatusBadge({ status }) {
  const dot =
    status === 'ACTIVE'
      ? 'bg-emerald-500'
      : status === 'COMPLETED'
        ? 'bg-blue-500'
        : 'bg-slate-400'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${ENROLLMENT_STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {ENROLLMENT_STATUS_LABELS[status] ?? status}
    </span>
  )
}

export function PricingTypeBadge({ pricingType }) {
  const isPackage = pricingType === 'PACKAGE'
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${
        isPackage
          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
          : 'bg-amber-50 text-amber-700 border-amber-200'
      }`}
    >
      {isPackage ? 'Package' : 'Per Lesson'}
    </span>
  )
}

const TXN_TYPE_STYLES = {
  INITIAL_ALLOCATION: 'bg-blue-50 text-blue-700 border-blue-200',
  EXTRA_ALLOCATION: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RESERVE: 'bg-amber-50 text-amber-700 border-amber-200',
  RELEASE: 'bg-slate-100 text-slate-700 border-slate-200',
  CONSUME_RESERVED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  CONSUME_UNRESERVED: 'bg-violet-50 text-violet-700 border-violet-200',
  ADJUSTMENT_ADD: 'bg-teal-50 text-teal-700 border-teal-200',
  ADJUSTMENT_REMOVE: 'bg-red-50 text-red-700 border-red-200',
}

export function TransactionTypeBadge({ type }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TXN_TYPE_STYLES[type] ?? 'bg-slate-100 text-slate-700 border-slate-200'}`}
    >
      {type.replaceAll('_', ' ')}
    </span>
  )
}

const READINESS_STYLES = {
  NOT_ASSESSED: 'bg-slate-100 text-slate-600 border-slate-200',
  NEEDS_PRACTICE: 'bg-amber-50 text-amber-700 border-amber-200',
  ALMOST_READY: 'bg-blue-50 text-blue-700 border-blue-200',
  READY: 'bg-emerald-50 text-emerald-700 border-emerald-200',
}

const READINESS_LABELS = {
  NOT_ASSESSED: 'Not Assessed',
  NEEDS_PRACTICE: 'Needs Practice',
  ALMOST_READY: 'Almost Ready',
  READY: 'Ready',
}

export function ReadinessBadge({ status }) {
  const key = status || 'NOT_ASSESSED'
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${READINESS_STYLES[key] ?? READINESS_STYLES.NOT_ASSESSED}`}
    >
      {READINESS_LABELS[key] ?? key.replaceAll('_', ' ')}
    </span>
  )
}

const DOC_STATUS_STYLES = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  VERIFIED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  EXPIRED: 'bg-slate-100 text-slate-600 border-slate-200',
}

const DOC_STATUS_LABELS = {
  PENDING: 'Pending',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
}

export function DocumentStatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${DOC_STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}
    >
      {DOC_STATUS_LABELS[status] ?? status}
    </span>
  )
}

const LICENCE_STATUS_STYLES = {
  DOCUMENTS_PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  DOCUMENTS_VERIFIED: 'bg-sky-50 text-sky-700 border-sky-200',
  LL_APPLICATION_SUBMITTED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  LL_ISSUED: 'bg-blue-50 text-blue-700 border-blue-200',
  TRAINING_IN_PROGRESS: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  READY_FOR_TEST: 'bg-teal-50 text-teal-700 border-teal-200',
  TEST_BOOKED: 'bg-violet-50 text-violet-700 border-violet-200',
  TEST_FAILED: 'bg-red-50 text-red-700 border-red-200',
  TEST_PASSED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DL_APPLICATION_SUBMITTED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  DL_ISSUED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  CLOSED: 'bg-slate-100 text-slate-600 border-slate-200',
}

export function LicenceStatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${LICENCE_STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}
    >
      {(status || '').replaceAll('_', ' ')}
    </span>
  )
}

const TEST_STATUS_STYLES = {
  SCHEDULED: 'bg-blue-50 text-blue-700 border-blue-200',
  PASSED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FAILED: 'bg-red-50 text-red-700 border-red-200',
  ABSENT: 'bg-amber-50 text-amber-700 border-amber-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
}

export function DrivingTestStatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TEST_STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}
    >
      {(status || '').replaceAll('_', ' ')}
    </span>
  )
}

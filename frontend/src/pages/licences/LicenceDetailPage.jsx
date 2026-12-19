import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  FileText,
  IndianRupee,
  Loader2,
  Plus,
} from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../../components/Modal'
import {
  DocumentStatusBadge,
  DrivingTestStatusBadge,
  LicenceStatusBadge,
  ReadinessBadge,
  VehicleBadge,
} from '../../components/StatusBadge'
import { extractApiError } from '../../services/api'
import { listLearnerDocuments } from '../../services/documents'
import { fetchInstructors } from '../../services/instructors'
import {
  addGovernmentFee,
  bookDrivingTest,
  cancelDrivingTest,
  getLicenceApplication,
  getLicenceEligibility,
  recordDrivingTestResult,
  saveLearnerLicence,
  savePermanentLicence,
  updateLicenceApplication,
} from '../../services/licences'
import { listLearnerTheoryAttempts } from '../../services/theory'
import { fetchVehicles } from '../../services/vehicles'
import { formatDateTimeIST, formatLabel } from '../../utils/format'

const VALID_NEXT_TRANSITIONS = {
  DOCUMENTS_PENDING: ['DOCUMENTS_VERIFIED'],
  DOCUMENTS_VERIFIED: ['LL_APPLICATION_SUBMITTED', 'LL_ISSUED'],
  LL_APPLICATION_SUBMITTED: ['LL_ISSUED'],
  LL_ISSUED: ['TRAINING_IN_PROGRESS', 'READY_FOR_TEST'],
  TRAINING_IN_PROGRESS: ['READY_FOR_TEST'],
  READY_FOR_TEST: ['TRAINING_IN_PROGRESS'],
  TEST_BOOKED: [],
  TEST_FAILED: ['TRAINING_IN_PROGRESS', 'READY_FOR_TEST'],
  TEST_PASSED: ['DL_APPLICATION_SUBMITTED'],
  DL_APPLICATION_SUBMITTED: ['DL_ISSUED'],
  DL_ISSUED: ['CLOSED'],
  CLOSED: [],
}

export function LicenceDetailPage() {
  const { applicationId } = useParams()
  const queryClient = useQueryClient()

  const [llModal, setLlModal] = useState(false)
  const [testModal, setTestModal] = useState(false)
  const [resultTarget, setResultTarget] = useState(null)
  const [dlModal, setDlModal] = useState(false)
  const [feeModal, setFeeModal] = useState(false)

  const [llForm, setLlForm] = useState({ licence_number: '', issue_date: '', expiry_date: '', issuing_authority: 'MH-12 Pune RTO', application_reference: '' })
  const [testForm, setTestForm] = useState({ rto_centre: 'MH-12 Alandi Road RTO', appointment_time: '', duration_minutes: 60, instructor_id: '', vehicle_id: '', vehicle_override_reason: '', readiness_override_reason: '' })
  const [resultForm, setResultForm] = useState({ result: 'PASSED', examiner_feedback: '', failure_reason: '', recommended_extra_lessons: 0 })
  const [dlForm, setDlForm] = useState({ licence_number: '', issue_date: '', expiry_date: '', issuing_authority: 'MH-12 Pune RTO' })
  const [feeForm, setFeeForm] = useState({ fee_type: 'LL_APPLICATION_FEE', amount: '', payment_date: '', receipt_reference: '', payment_status: 'PAID', notes: '' })

  const appQuery = useQuery({
    queryKey: ['licence-application', applicationId],
    queryFn: () => getLicenceApplication(applicationId),
  })

  const eligQuery = useQuery({
    queryKey: ['licence-eligibility', applicationId],
    queryFn: () => getLicenceEligibility(applicationId),
  })

  const app = appQuery.data

  const docsQuery = useQuery({
    queryKey: ['learner-documents', app?.learner_id],
    queryFn: () => listLearnerDocuments(app.learner_id, false),
    enabled: Boolean(app?.learner_id),
  })

  const theoryQuery = useQuery({
    queryKey: ['learner-theory-attempts', app?.learner_id],
    queryFn: () => listLearnerTheoryAttempts(app.learner_id),
    enabled: Boolean(app?.learner_id),
  })

  const instructorsQuery = useQuery({
    queryKey: ['instructors', { page: 1, page_size: 100 }],
    queryFn: () => fetchInstructors({ page: 1, page_size: 100 }),
    enabled: testModal,
  })

  const vehiclesQuery = useQuery({
    queryKey: ['vehicles', { page: 1, page_size: 100 }],
    queryFn: () => fetchVehicles({ page: 1, page_size: 100 }),
    enabled: testModal,
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['licence-application', applicationId] })
    queryClient.invalidateQueries({ queryKey: ['licence-eligibility', applicationId] })
    queryClient.invalidateQueries({ queryKey: ['licence-applications'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const transitionMutation = useMutation({
    mutationFn: (nextStatus) => updateLicenceApplication(applicationId, { status: nextStatus }),
    onSuccess: () => { toast.success('Workflow stage updated.'); invalidateAll() },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const llMutation = useMutation({
    mutationFn: () =>
      saveLearnerLicence(applicationId, {
        ...llForm,
        expiry_date: llForm.expiry_date || null,
        application_reference: llForm.application_reference || null,
      }),
    onSuccess: () => { toast.success('Learner licence saved.'); setLlModal(false); invalidateAll() },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const bookTestMutation = useMutation({
    mutationFn: () =>
      bookDrivingTest(applicationId, {
        rto_centre: testForm.rto_centre,
        appointment_time: new Date(testForm.appointment_time).toISOString(),
        duration_minutes: Number(testForm.duration_minutes),
        instructor_id: testForm.instructor_id || null,
        vehicle_id: testForm.vehicle_id,
        vehicle_override_reason: testForm.vehicle_override_reason || null,
        readiness_override_reason: testForm.readiness_override_reason || null,
      }),
    onSuccess: () => { toast.success('RTO driving test booked (no practical credit deducted).'); setTestModal(false); invalidateAll() },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const cancelTestMutation = useMutation({
    mutationFn: (testId) => cancelDrivingTest(testId, 'Cancelled by admin'),
    onSuccess: () => { toast.success('RTO test cancelled.'); invalidateAll() },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const resultMutation = useMutation({
    mutationFn: () =>
      recordDrivingTestResult(resultTarget.id, {
        ...resultForm,
        recommended_extra_lessons: Number(resultForm.recommended_extra_lessons || 0),
        examiner_feedback: resultForm.examiner_feedback || null,
        failure_reason: resultForm.failure_reason || null,
      }),
    onSuccess: () => { toast.success('Driving test result recorded.'); setResultTarget(null); invalidateAll() },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const dlMutation = useMutation({
    mutationFn: () =>
      savePermanentLicence(applicationId, {
        ...dlForm,
        expiry_date: dlForm.expiry_date || null,
      }),
    onSuccess: () => { toast.success('Permanent driving licence recorded.'); setDlModal(false); invalidateAll() },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const feeMutation = useMutation({
    mutationFn: () =>
      addGovernmentFee(applicationId, {
        ...feeForm,
        amount: Number(feeForm.amount),
        payment_date: feeForm.payment_date || null,
        receipt_reference: feeForm.receipt_reference || null,
        notes: feeForm.notes || null,
      }),
    onSuccess: () => { toast.success('Government fee record saved.'); setFeeModal(false); invalidateAll() },
    onError: (err) => toast.error(extractApiError(err)),
  })

  if (appQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading licence application...
      </div>
    )
  }

  if (appQuery.isError || !app) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {extractApiError(appQuery.error, 'Application not found.')}
      </div>
    )
  }

  const elig = eligQuery.data
  const nextStages = VALID_NEXT_TRANSITIONS[app.status] || []
  const docs = docsQuery.data || []
  const feesTotal = (app.government_fees || []).reduce((sum, f) => sum + Number(f.amount || 0), 0)

  return (
    <div className="space-y-6">
      <Link to="/licences" className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700">
        <ArrowLeft className="h-4 w-4" /> Back to Licence &amp; RTO
      </Link>

      {/* Header card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold text-slate-900">{app.learner_name || 'Learner'}</h2>
              <VehicleBadge vehicle={app.licence_category} />
              <LicenceStatusBadge status={app.status} />
              <span className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                app.service_mode === 'ASSISTED' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}>
                {app.service_mode === 'ASSISTED' ? 'Assisted Service' : 'Tracking Only'}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {app.course_name || 'Standalone application'}
              {app.external_reference && ` · RTO Ref: ${app.external_reference}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {nextStages.map((stage) => (
              <button
                key={stage}
                type="button"
                disabled={transitionMutation.isPending}
                onClick={() => transitionMutation.mutate(stage)}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Move to {stage.replaceAll('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Eligibility warnings */}
        {elig?.warnings?.length > 0 && (
          <div className="mt-4 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            {elig.warnings.map((w, i) => (
              <p key={i} className="flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {w}</p>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Learner Licence */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Learner Licence (LL)</h3>
            <button type="button" onClick={() => setLlModal(true)} className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">
              {app.learner_licence ? 'Update LL' : 'Record LL'}
            </button>
          </div>
          {!app.learner_licence ? (
            <p className="text-xs text-slate-500">No learner licence recorded yet.</p>
          ) : (
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div><dt className="text-slate-500">LL Number</dt><dd className="font-semibold text-slate-900">{app.learner_licence.licence_number}</dd></div>
              <div><dt className="text-slate-500">Status</dt><dd className="font-semibold text-slate-900">{app.learner_licence.validity_status}</dd></div>
              <div><dt className="text-slate-500">Issue Date</dt><dd className="text-slate-800">{app.learner_licence.issue_date}</dd></div>
              <div><dt className="text-slate-500">Earliest Test Date</dt><dd className="font-semibold text-blue-700">{app.learner_licence.earliest_test_date}</dd></div>
              <div><dt className="text-slate-500">Suggested Expiry (+6 mo)</dt><dd className="text-slate-600">{app.learner_licence.suggested_expiry_date}</dd></div>
              <div><dt className="text-slate-500">Official Expiry</dt><dd className="font-semibold text-slate-900">{app.learner_licence.expiry_date}</dd></div>
            </dl>
          )}
        </section>

        {/* Training, Theory & Document Checklist */}
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Readiness &amp; Checklist</h3>
            <Link to={`/documents?learner_id=${app.learner_id}`} className="text-xs font-medium text-blue-600 hover:underline">Manage Docs</Link>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span>School Readiness: <ReadinessBadge status={elig?.latest_readiness_status} /></span>
            <span>Legal LL Eligibility:{' '}
              <b className={elig?.is_legally_eligible_today ? 'text-emerald-700' : 'text-amber-700'}>
                {elig?.is_legally_eligible_today ? 'Eligible Today' : 'Not Yet Eligible'}
              </b>
            </span>
          </div>
          <div className="text-xs text-slate-600">
            Completed practical lessons: <b>{elig?.completed_practical_lessons ?? 0}</b> · Verified docs: <b>{elig?.documents_verified_count ?? 0}</b> · Pending docs: <b>{elig?.documents_pending_count ?? 0}</b> · Theory attempts: <b>{(theoryQuery.data || []).length}</b>
          </div>
          {docs.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {docs.map((d) => (
                <span key={d.id} className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px]">
                  <FileText className="h-3 w-3 text-slate-400" />
                  {formatLabel(d.document_type)}
                  <DocumentStatusBadge status={d.verification_status} />
                </span>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* RTO Driving Tests */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CalendarClock className="h-4 w-4 text-blue-600" /> RTO Driving Test Attempts
            </h3>
            <p className="text-xs text-slate-500">Checks conflicts with practical lessons bidirectionally. Does NOT consume practical lesson credits.</p>
          </div>
          <button type="button" onClick={() => setTestModal(true)} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Book RTO Test
          </button>
        </div>
        {(app.driving_tests || []).length === 0 ? (
          <p className="text-xs text-slate-500">No driving test appointments booked yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {app.driving_tests.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">Attempt #{t.attempt_number} · {t.rto_centre}</span>
                    <DrivingTestStatusBadge status={t.status} />
                  </div>
                  <p className="mt-0.5 text-slate-600">
                    {formatDateTimeIST(t.appointment_time)} · Vehicle: {t.vehicle_label || '—'} · Instructor: {t.instructor_name || '—'}
                  </p>
                  {t.vehicle_override_reason && <p className="text-amber-700">Vehicle override: {t.vehicle_override_reason}</p>}
                  {t.failure_reason && <p className="text-red-700">Failure reason: {t.failure_reason}</p>}
                  {t.examiner_feedback && <p className="text-slate-600">Feedback: {t.examiner_feedback}</p>}
                </div>
                {t.status === 'SCHEDULED' && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setResultTarget(t)} className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 hover:bg-emerald-100">
                      Record Result
                    </button>
                    <button type="button" onClick={() => cancelTestMutation.mutate(t.id)} className="rounded border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50">
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Permanent Driving Licence */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Permanent Driving Licence (DL)</h3>
            <button type="button" onClick={() => setDlModal(true)} className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100">
              {app.permanent_licence ? 'Recorded' : 'Record DL'}
            </button>
          </div>
          {!app.permanent_licence ? (
            <p className="text-xs text-slate-500">Recorded separately after passing the RTO test and receiving the official licence.</p>
          ) : (
            <div className="space-y-1 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> {app.permanent_licence.licence_number}</p>
              <p className="text-slate-600">Issued: {app.permanent_licence.issue_date} {app.permanent_licence.expiry_date && `· Expires: ${app.permanent_licence.expiry_date}`}</p>
              <p className="text-slate-500">{app.permanent_licence.issuing_authority}</p>
            </div>
          )}
        </section>

        {/* Government Fee Records */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <IndianRupee className="h-4 w-4 text-slate-600" /> Government / RTO Fees
              </h3>
              <p className="text-[11px] text-slate-500">Tracked separately from driving school course revenue.</p>
            </div>
            <button type="button" onClick={() => setFeeModal(true)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
              + Add Fee
            </button>
          </div>
          {(app.government_fees || []).length === 0 ? (
            <p className="text-xs text-slate-500">No government fee records logged.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {app.government_fees.map((f) => (
                <div key={f.id} className="flex items-center justify-between rounded border border-slate-100 bg-slate-50 px-3 py-2">
                  <div>
                    <p className="font-medium text-slate-800">{formatLabel(f.fee_type)}</p>
                    <p className="text-slate-500">{f.payment_status} {f.receipt_reference && `· ${f.receipt_reference}`}</p>
                  </div>
                  <span className="font-semibold text-slate-900">₹{Number(f.amount).toFixed(2)}</span>
                </div>
              ))}
              <p className="pt-1 text-right font-semibold text-slate-700">Total recorded: ₹{feesTotal.toFixed(2)}</p>
            </div>
          )}
        </section>
      </div>

      {/* Audit history */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Status History</h3>
        <div className="space-y-2 text-xs">
          {(app.history || []).map((h) => (
            <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-blue-200 pl-3">
              <div>
                <span className="font-medium text-slate-800">
                  {h.previous_status ? `${h.previous_status} → ` : ''}{h.new_status}
                </span>
                {h.reason && <span className="text-slate-500"> — {h.reason}</span>}
              </div>
              <span className="text-slate-400">{formatDateTimeIST(h.changed_at)}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Modals */}
      <Modal open={llModal} onClose={() => setLlModal(false)} title="Record Learner Licence (LL)" description="System calculates +30 days test eligibility and +6 calendar months suggested expiry.">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); llMutation.mutate() }}>
          <input required placeholder="LL Number *" value={llForm.licence_number} onChange={(e) => setLlForm((p) => ({ ...p, licence_number: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-slate-600">Issue Date *</label><input required type="date" value={llForm.issue_date} onChange={(e) => setLlForm((p) => ({ ...p, issue_date: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
            <div><label className="text-xs text-slate-600">Official Expiry (override)</label><input type="date" value={llForm.expiry_date} onChange={(e) => setLlForm((p) => ({ ...p, expiry_date: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
          </div>
          <input placeholder="Issuing Authority" value={llForm.issuing_authority} onChange={(e) => setLlForm((p) => ({ ...p, issuing_authority: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Application Reference (optional)" value={llForm.application_reference} onChange={(e) => setLlForm((p) => ({ ...p, application_reference: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setLlModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={llMutation.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Save LL</button>
          </div>
        </form>
      </Modal>

      <Modal open={testModal} onClose={() => setTestModal(false)} title="Book RTO Driving Test" description="Checks bidirectional vehicle & instructor conflicts with practical lessons.">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); bookTestMutation.mutate() }}>
          <input required placeholder="RTO Centre *" value={testForm.rto_centre} onChange={(e) => setTestForm((p) => ({ ...p, rto_centre: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-slate-600">Appointment Date/Time *</label><input required type="datetime-local" value={testForm.appointment_time} onChange={(e) => setTestForm((p) => ({ ...p, appointment_time: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
            <div><label className="text-xs text-slate-600">Duration (min)</label><input type="number" min={15} max={240} value={testForm.duration_minutes} onChange={(e) => setTestForm((p) => ({ ...p, duration_minutes: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
          </div>
          <select required value={testForm.vehicle_id} onChange={(e) => setTestForm((p) => ({ ...p, vehicle_id: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select vehicle *</option>
            {(vehiclesQuery.data?.items || []).map((v) => <option key={v.id} value={v.id}>{v.registration_number} — {v.make} {v.model} ({v.vehicle_type})</option>)}
          </select>
          <select value={testForm.instructor_id} onChange={(e) => setTestForm((p) => ({ ...p, instructor_id: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Escort Instructor (optional)</option>
            {(instructorsQuery.data?.items || []).map((i) => <option key={i.id} value={i.id}>{i.full_name}</option>)}
          </select>
          <input placeholder="Vehicle override reason (if course lacks test vehicle)" value={testForm.vehicle_override_reason} onChange={(e) => setTestForm((p) => ({ ...p, vehicle_override_reason: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Readiness override reason (if learner not assessed READY)" value={testForm.readiness_override_reason} onChange={(e) => setTestForm((p) => ({ ...p, readiness_override_reason: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTestModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={bookTestMutation.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Book Test</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(resultTarget)} onClose={() => setResultTarget(null)} title="Record Driving Test Result">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); resultMutation.mutate() }}>
          <select value={resultForm.result} onChange={(e) => setResultForm((p) => ({ ...p, result: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="PASSED">PASSED</option>
            <option value="FAILED">FAILED</option>
            <option value="ABSENT">ABSENT</option>
          </select>
          <textarea placeholder="Examiner feedback" rows={2} value={resultForm.examiner_feedback} onChange={(e) => setResultForm((p) => ({ ...p, examiner_feedback: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {resultForm.result === 'FAILED' && (
            <>
              <input placeholder="Failure reason" value={resultForm.failure_reason} onChange={(e) => setResultForm((p) => ({ ...p, failure_reason: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input type="number" min={0} placeholder="Recommended extra lessons" value={resultForm.recommended_extra_lessons} onChange={(e) => setResultForm((p) => ({ ...p, recommended_extra_lessons: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setResultTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={resultMutation.isPending} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white">Save Result</button>
          </div>
        </form>
      </Modal>

      <Modal open={dlModal} onClose={() => setDlModal(false)} title="Record Permanent Driving Licence (DL)">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); dlMutation.mutate() }}>
          <input required placeholder="DL Number *" value={dlForm.licence_number} onChange={(e) => setDlForm((p) => ({ ...p, licence_number: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-slate-600">Issue Date *</label><input required type="date" value={dlForm.issue_date} onChange={(e) => setDlForm((p) => ({ ...p, issue_date: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
            <div><label className="text-xs text-slate-600">Expiry Date</label><input type="date" value={dlForm.expiry_date} onChange={(e) => setDlForm((p) => ({ ...p, expiry_date: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
          </div>
          <input placeholder="Issuing Authority" value={dlForm.issuing_authority} onChange={(e) => setDlForm((p) => ({ ...p, issuing_authority: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDlModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={dlMutation.isPending} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white">Save DL</button>
          </div>
        </form>
      </Modal>

      <Modal open={feeModal} onClose={() => setFeeModal(false)} title="Add Government Fee Record" description="Tracked separately from driving school course fees.">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); feeMutation.mutate() }}>
          <input required placeholder="Fee Type (e.g. LL_APPLICATION_FEE)" value={feeForm.fee_type} onChange={(e) => setFeeForm((p) => ({ ...p, fee_type: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input required type="number" step="0.01" min="0" placeholder="Amount (INR) *" value={feeForm.amount} onChange={(e) => setFeeForm((p) => ({ ...p, amount: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select value={feeForm.payment_status} onChange={(e) => setFeeForm((p) => ({ ...p, payment_status: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="PAID">PAID</option>
              <option value="PENDING">PENDING</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" value={feeForm.payment_date} onChange={(e) => setFeeForm((p) => ({ ...p, payment_date: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Receipt reference" value={feeForm.receipt_reference} onChange={(e) => setFeeForm((p) => ({ ...p, receipt_reference: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFeeModal(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={feeMutation.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Save Fee</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

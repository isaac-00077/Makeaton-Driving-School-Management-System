import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  FileBadge2,
  Loader2,
  PlusCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Modal } from '../../components/Modal'
import {
  EnrollmentStatusBadge,
  PricingTypeBadge,
  TransactionTypeBadge,
  VehicleBadge,
} from '../../components/StatusBadge'
import { extractApiError } from '../../services/api'
import {
  allocateExtraLessons,
  cancelEnrollment,
  completeEnrollment,
  fetchCreditTransactions,
  fetchEnrollment,
} from '../../services/enrollments'
import { formatDateIST, formatDateTimeIST } from '../../utils/format'

export function EnrollmentDetailPage() {
  const { enrollmentId } = useParams()
  const queryClient = useQueryClient()

  const [extraModalOpen, setExtraModalOpen] = useState(false)
  const [extraQty, setExtraQty] = useState('2')
  const [extraUnitPrice, setExtraUnitPrice] = useState('')
  const [extraNotes, setExtraNotes] = useState('')
  const [reactivate, setReactivate] = useState(false)
  const [confirmAction, setConfirmAction] = useState(null)

  const enrollmentQuery = useQuery({
    queryKey: ['enrollment', enrollmentId],
    queryFn: () => fetchEnrollment(enrollmentId),
    enabled: Boolean(enrollmentId),
  })

  const transactionsQuery = useQuery({
    queryKey: ['enrollment-transactions', enrollmentId],
    queryFn: () => fetchCreditTransactions(enrollmentId),
    enabled: Boolean(enrollmentId),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['enrollment', enrollmentId] })
    queryClient.invalidateQueries({ queryKey: ['enrollment-transactions', enrollmentId] })
    queryClient.invalidateQueries({ queryKey: ['enrollments'] })
    queryClient.invalidateQueries({ queryKey: ['learner-enrollments'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const extraMutation = useMutation({
    mutationFn: (payload) => allocateExtraLessons(enrollmentId, payload),
    onSuccess: () => {
      toast.success('Extra lesson credits allocated.')
      setExtraModalOpen(false)
      setExtraQty('2')
      setExtraUnitPrice('')
      setExtraNotes('')
      setReactivate(false)
      invalidate()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to allocate extra lessons.')),
  })

  const actionMutation = useMutation({
    mutationFn: (action) =>
      action === 'cancel' ? cancelEnrollment(enrollmentId) : completeEnrollment(enrollmentId),
    onSuccess: (_, action) => {
      toast.success(action === 'cancel' ? 'Enrollment cancelled.' : 'Enrollment marked completed.')
      setConfirmAction(null)
      invalidate()
    },
    onError: (err) => toast.error(extractApiError(err, 'Action failed.')),
  })

  if (enrollmentQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
        Loading enrollment details...
      </div>
    )
  }

  if (enrollmentQuery.isError || !enrollmentQuery.data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm font-medium text-red-600">
          {extractApiError(enrollmentQuery.error, 'Enrollment not found.')}
        </p>
        <Link
          to="/enrollments"
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Enrollments
        </Link>
      </div>
    )
  }

  const enr = enrollmentQuery.data
  const txns = transactionsQuery.data ?? []
  const progressPct =
    enr.total_lessons > 0 ? Math.min(100, Math.round((enr.consumed_lessons / enr.total_lessons) * 100)) : 0

  const courseExtraPrice =
    enr.course?.extra_lesson_price != null
      ? Number(enr.course.extra_lesson_price)
      : enr.course?.pricing_type === 'PER_LESSON'
        ? Number(enr.course.price)
        : null

  const needsManualUnitPrice = courseExtraPrice == null

  const handleExtraSubmit = (e) => {
    e.preventDefault()
    const qty = Number(extraQty)
    if (!Number.isInteger(qty) || qty <= 0) {
      toast.error('Enter a positive whole number of lessons.')
      return
    }
    if (needsManualUnitPrice && (!extraUnitPrice.trim() || Number(extraUnitPrice) < 0)) {
      toast.error('Provide an authorized unit price per extra lesson.')
      return
    }
    extraMutation.mutate({
      quantity: qty,
      unit_price: needsManualUnitPrice ? Number(extraUnitPrice).toFixed(2) : null,
      reactivate_if_completed: enr.status === 'COMPLETED' ? reactivate : false,
      notes: extraNotes.trim() || null,
    })
  }

  return (
    <div className="space-y-6">
      <Link
        to="/enrollments"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Enrollments
      </Link>

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-semibold text-slate-900">
              {enr.course?.name ?? 'Enrollment'}
            </h2>
            <EnrollmentStatusBadge status={enr.status} />
            <VehicleBadge vehicle={enr.vehicle_type} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Learner:{' '}
            <Link
              to={`/learners/${enr.learner_id}`}
              className="font-medium text-blue-600 hover:underline"
            >
              {enr.learner?.full_name ?? enr.learner_id}
            </Link>{' '}
            · Enrolled {formatDateIST(enr.enrollment_date)} · Agreed Fee:{' '}
            <span className="font-semibold text-slate-900">
              ₹{Number(enr.agreed_price).toLocaleString('en-IN')}
            </span>{' '}
            <span className="text-xs text-slate-400">(payment tracking not yet implemented)</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={`/progress?enrollment_id=${enr.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ClipboardCheck className="h-4 w-4 text-emerald-600" />
            Progress &amp; Readiness
          </Link>
          <Link
            to={`/licences?new=1&learner_id=${enr.learner_id}&enrollment_id=${enr.id}`}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
              enr.course?.includes_licence_service
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileBadge2 className="h-4 w-4" />
            {enr.course?.includes_licence_service ? 'Licence (Assisted)' : 'Licence App'}
          </Link>
          {enr.status !== 'CANCELLED' && (
            <button
              type="button"
              onClick={() => setExtraModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <PlusCircle className="h-4 w-4" />
              Add Extra Lessons
            </button>
          )}
          {enr.status === 'ACTIVE' && (
            <>
              <button
                type="button"
                onClick={() => setConfirmAction('complete')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-4 w-4" />
                Complete
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('cancel')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                <Ban className="h-4 w-4" />
                Cancel
              </button>
            </>
          )}
        </div>
      </div>

      {/* Lesson Credits Summary & Progress */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">Lesson Credits</h3>
          <span className="text-xs font-medium text-slate-500">
            {progressPct}% consumed ({enr.consumed_lessons} / {enr.total_lessons})
          </span>
        </div>

        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-blue-600 transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-5">
          {[
            { label: 'Total Allocated', value: enr.total_lessons, color: 'text-slate-900' },
            { label: 'Consumed', value: enr.consumed_lessons, color: 'text-indigo-700' },
            { label: 'Remaining', value: enr.remaining_lessons, color: 'text-blue-700' },
            { label: 'Reserved', value: enr.reserved_lessons, color: 'text-amber-700' },
            { label: 'Available to Book', value: enr.available_lessons, color: 'text-emerald-700' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-center">
              <p className="text-xs font-medium text-slate-500">{stat.label}</p>
              <p className={`mt-1 text-2xl font-bold ${stat.color}`}>{stat.value}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Snapshot & Course Details */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900">Snapshotted Terms</h3>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Pricing Model</dt>
              <dd>{enr.course && <PricingTypeBadge pricingType={enr.course.pricing_type} />}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Vehicle Type</dt>
              <dd className="font-medium text-slate-900">{enr.vehicle_type}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Lesson Duration</dt>
              <dd className="font-medium text-slate-900">{enr.duration_minutes} minutes</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Original Agreed Fee</dt>
              <dd className="font-semibold text-slate-900">
                ₹{Number(enr.agreed_price).toLocaleString('en-IN')}
              </dd>
            </div>
            {enr.notes && (
              <div className="border-t border-slate-100 pt-3">
                <dt className="text-xs text-slate-500">Notes</dt>
                <dd className="mt-1 whitespace-pre-wrap text-slate-700">{enr.notes}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* Credit Transaction Ledger */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-2">
          <div className="border-b border-slate-200 px-6 py-4">
            <h3 className="text-base font-semibold text-slate-900">Credit Transaction History</h3>
            <p className="text-xs text-slate-500">Append-only audit ledger of all credit events.</p>
          </div>
          {transactionsQuery.isLoading ? (
            <div className="flex items-center justify-center py-10 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading transactions...
            </div>
          ) : txns.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">No credit transactions recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Qty</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Notes</th>
                    <th className="px-4 py-3">Recorded (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {txns.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3">
                        <TransactionTypeBadge type={t.transaction_type} />
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{t.quantity}</td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {t.amount != null ? `₹${Number(t.amount).toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{t.notes ?? '—'}</td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {formatDateTimeIST(t.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Extra Lessons Modal */}
      <Modal
        open={extraModalOpen}
        onClose={extraMutation.isPending ? () => {} : () => setExtraModalOpen(false)}
        title="Allocate Extra Lesson Credits"
        description="Adds extra lesson credits without modifying the original agreed course fee."
        size="md"
      >
        <form onSubmit={handleExtraSubmit} className="space-y-4">
          <div>
            <label htmlFor="ext-qty" className="block text-sm font-medium text-slate-700">
              Number of Extra Lessons <span className="text-red-500">*</span>
            </label>
            <input
              id="ext-qty"
              type="number"
              min="1"
              step="1"
              value={extraQty}
              onChange={(e) => setExtraQty(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          {needsManualUnitPrice ? (
            <div>
              <label htmlFor="ext-price" className="block text-sm font-medium text-slate-700">
                Authorized Price per Lesson (₹) <span className="text-red-500">*</span>
              </label>
              <input
                id="ext-price"
                type="number"
                min="0"
                step="0.01"
                value={extraUnitPrice}
                onChange={(e) => setExtraUnitPrice(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              />
            </div>
          ) : (
            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              Rate: <strong>₹{courseExtraPrice.toLocaleString('en-IN')} / lesson</strong> · Estimated
              fee:{' '}
              <strong>
                ₹{(courseExtraPrice * (Number(extraQty) > 0 ? Number(extraQty) : 0)).toLocaleString('en-IN')}
              </strong>{' '}
              <span className="text-xs text-slate-400">(recorded as unpaid)</span>
            </div>
          )}

          {enr.status === 'COMPLETED' && (
            <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <input
                type="checkbox"
                checked={reactivate}
                onChange={(e) => setReactivate(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-amber-400"
              />
              Reactivate this completed enrollment back to ACTIVE so the new credits can be booked.
            </label>
          )}

          <div>
            <label htmlFor="ext-notes" className="block text-sm font-medium text-slate-700">
              Notes
            </label>
            <textarea
              id="ext-notes"
              rows={2}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="Reason for extra lesson allocation..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setExtraModalOpen(false)}
              disabled={extraMutation.isPending}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={extraMutation.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {extraMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Allocate Credits
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction === 'cancel' ? 'Cancel Enrollment' : 'Complete Enrollment'}
        description={
          confirmAction === 'cancel'
            ? 'Cancel this enrollment? Allowed only when zero lessons remain reserved.'
            : 'Mark this enrollment as COMPLETED? Allowed only when all lesson credits are consumed and none are reserved.'
        }
        confirmLabel={confirmAction === 'cancel' ? 'Cancel Enrollment' : 'Mark Completed'}
        variant={confirmAction === 'cancel' ? 'danger' : 'primary'}
        isLoading={actionMutation.isPending}
        onConfirm={() => {
          if (confirmAction && !actionMutation.isPending) {
            actionMutation.mutate(confirmAction)
          }
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  )
}

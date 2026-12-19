import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Calendar,
  Loader2,
  Mail,
  MapPin,
  MessageSquarePlus,
  Pencil,
  Phone,
  ShieldCheck,
  UserCheck,
  UserMinus,
} from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import {
  EnquiryStatusBadge,
  LearnerStatusBadge,
  SourceBadge,
  VehicleBadge,
} from '../../components/StatusBadge'
import { extractApiError } from '../../services/api'
import {
  deactivateLearner,
  fetchLearner,
  reactivateLearner,
  updateLearner,
} from '../../services/learners'
import {
  formatDateIST,
  formatDateTimeIST,
  formatLabel,
  formatTime12Hour,
  getInitials,
} from '../../utils/format'
import { LearnerFormModal } from './LearnerFormModal'

export function LearnerProfilePage() {
  const { learnerId } = useParams()
  const queryClient = useQueryClient()
  const [editOpen, setEditOpen] = useState(false)
  const [confirmAction, setConfirmAction] = useState(null)

  const learnerQuery = useQuery({
    queryKey: ['learner', learnerId],
    queryFn: () => fetchLearner(learnerId),
    enabled: Boolean(learnerId),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['learner', learnerId] })
    queryClient.invalidateQueries({ queryKey: ['learners'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => updateLearner(id, payload),
    onSuccess: () => {
      toast.success('Learner profile updated.')
      setEditOpen(false)
      invalidate()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update learner profile.')),
  })

  const statusMutation = useMutation({
    mutationFn: (action) =>
      action === 'deactivate' ? deactivateLearner(learnerId) : reactivateLearner(learnerId),
    onSuccess: (_, action) => {
      toast.success(action === 'deactivate' ? 'Learner deactivated.' : 'Learner reactivated.')
      setConfirmAction(null)
      invalidate()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update learner status.')),
  })

  if (learnerQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
        Loading learner profile...
      </div>
    )
  }

  if (learnerQuery.isError || !learnerQuery.data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm font-medium text-red-600">
          {extractApiError(learnerQuery.error, 'Learner not found.')}
        </p>
        <Link
          to="/learners"
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Learners
        </Link>
      </div>
    )
  }

  const learner = learnerQuery.data

  return (
    <div className="space-y-6">
      <Link
        to="/learners"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Learners
      </Link>

      {/* Profile Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-slate-900 text-lg font-semibold text-white">
            {getInitials(learner.full_name)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-semibold text-slate-900">{learner.full_name}</h2>
              <LearnerStatusBadge status={learner.status} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" />
                {learner.phone}
              </span>
              {learner.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" />
                  {learner.email}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                Joined {formatDateIST(learner.created_at)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Pencil className="h-4 w-4" />
            Edit Profile
          </button>
          {learner.status === 'ACTIVE' ? (
            <button
              type="button"
              onClick={() => setConfirmAction('deactivate')}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100"
            >
              <UserMinus className="h-4 w-4" />
              Deactivate
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmAction('reactivate')}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <UserCheck className="h-4 w-4" />
              Reactivate
            </button>
          )}
        </div>
      </div>

      {/* Details Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Personal & Contact */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="text-base font-semibold text-slate-900">Personal &amp; Contact Information</h3>
            <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">Full Name</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{learner.full_name}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Phone</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{learner.phone}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Email</dt>
                <dd className="mt-0.5 text-slate-900">{learner.email ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Date of Birth</dt>
                <dd className="mt-0.5 text-slate-900">
                  {learner.date_of_birth ? formatDateIST(learner.date_of_birth) : '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Residential Address</dt>
                <dd className="mt-0.5 text-slate-900">{learner.address ?? '—'}</dd>
              </div>
            </dl>
          </section>

          {/* Driving Preferences */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="text-base font-semibold text-slate-900">Driving Preferences</h3>
            <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">Preferred Vehicle</dt>
                <dd className="mt-1">
                  <VehicleBadge vehicle={learner.preferred_vehicle} />
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Preferred Daily Time</dt>
                <dd className="mt-0.5 text-slate-900">
                  {formatTime12Hour(learner.preferred_time)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Learner Licence</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1.5 text-slate-900">
                  <ShieldCheck
                    className={`h-4 w-4 ${
                      learner.has_learner_licence ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  {learner.has_learner_licence ? 'Available' : 'Not yet obtained'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Preferred Instructor Gender</dt>
                <dd className="mt-0.5 text-slate-900">
                  {formatLabel(learner.preferred_instructor_gender)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Pickup Location</dt>
                <dd className="mt-0.5 inline-flex items-start gap-1.5 text-slate-900">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span>{learner.pickup_address ?? '—'}</span>
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Notes</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-slate-900">
                  {learner.notes ?? '—'}
                </dd>
              </div>
            </dl>
          </section>

          {/* Future sections placeholder */}
          <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6">
            <h3 className="text-sm font-semibold text-slate-700">Upcoming Modules</h3>
            <p className="mt-1 text-xs text-slate-500">
              Course enrollments, lesson schedules, payments, and licence processing are not
              implemented in Phase 1.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {['Enrollments', 'Lessons', 'Payments', 'Licence Status'].map((section) => (
                <div
                  key={section}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-center"
                >
                  <p className="text-xs font-medium text-slate-600">{section}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">Coming soon</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right sidebar */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="text-base font-semibold text-slate-900">Registration Origin</h3>
            {learner.enquiry ? (
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-center gap-2 text-emerald-700">
                  <MessageSquarePlus className="h-4 w-4" />
                  <span className="font-medium">Converted from Enquiry</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <SourceBadge source={learner.enquiry.source} />
                  <EnquiryStatusBadge status={learner.enquiry.status} />
                </div>
                <dl className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Enquiry ID</dt>
                    <dd className="mt-0.5 font-mono text-[11px] break-all text-slate-700">
                      {learner.enquiry.id}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Enquiry Date</dt>
                    <dd className="mt-0.5 text-slate-800">
                      {formatDateTimeIST(learner.enquiry.created_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Trial Requested</dt>
                    <dd className="mt-0.5 text-slate-800">
                      {learner.enquiry.trial_required ? 'Yes' : 'No'}
                    </dd>
                  </div>
                  {learner.enquiry.notes && (
                    <div>
                      <dt className="text-slate-500">Original Notes</dt>
                      <dd className="mt-0.5 whitespace-pre-wrap text-slate-800">
                        {learner.enquiry.notes}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                Registered directly without a prior enquiry record.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs text-xs text-slate-500 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Record Metadata</h3>
            <p>
              <span className="font-medium text-slate-700">Created:</span>{' '}
              {formatDateTimeIST(learner.created_at)}
            </p>
            <p>
              <span className="font-medium text-slate-700">Last Updated:</span>{' '}
              {formatDateTimeIST(learner.updated_at)}
            </p>
            <p className="font-mono text-[11px] break-all text-slate-400 pt-1">
              ID: {learner.id}
            </p>
          </section>
        </div>
      </div>

      <LearnerFormModal
        open={editOpen}
        learner={learner}
        isSubmitting={updateMutation.isPending}
        onClose={() => setEditOpen(false)}
        onSubmitCreate={() => {}}
        onSubmitUpdate={(id, payload) => updateMutation.mutate({ id, payload })}
      />

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction === 'deactivate' ? 'Deactivate Learner' : 'Reactivate Learner'}
        description={
          confirmAction === 'deactivate'
            ? `Deactivate ${learner.full_name}? Their historical record and enquiry link remain intact.`
            : `Reactivate ${learner.full_name}'s learner profile?`
        }
        confirmLabel={confirmAction === 'deactivate' ? 'Deactivate' : 'Reactivate'}
        variant={confirmAction === 'deactivate' ? 'danger' : 'primary'}
        isLoading={statusMutation.isPending}
        onConfirm={() => {
          if (confirmAction && !statusMutation.isPending) {
            statusMutation.mutate(confirmAction)
          }
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  )
}

import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Car,
  CheckCircle2,
  ClipboardCheck,
  FileBadge2,
  FileText,
  Loader2,
  Mail,
  MapPin,
  MessageSquarePlus,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import {
  DocumentStatusBadge,
  EnquiryStatusBadge,
  EnrollmentStatusBadge,
  InstructorStatusBadge,
  LearnerStatusBadge,
  LicenceStatusBadge,
  QualificationBadge,
  SourceBadge,
  VehicleBadge,
  VehicleStatusBadge,
} from '../../components/StatusBadge'
import { extractApiError } from '../../services/api'
import { listLearnerDocuments, listLearnerSignatures } from '../../services/documents'
import { createEnrollment, fetchLearnerEnrollments } from '../../services/enrollments'
import {
  deactivateLearner,
  fetchLearner,
  fetchLearnerRecommendations,
  reactivateLearner,
  updateLearner,
} from '../../services/learners'
import { listLicenceApplications } from '../../services/licences'
import { listLearnerTheoryAttempts } from '../../services/theory'
import {
  formatDateIST,
  formatDateTimeIST,
  formatLabel,
  formatTime12Hour,
  getInitials,
} from '../../utils/format'
import { EnrollLearnerModal } from '../enrollments/EnrollLearnerModal'
import { LearnerFormModal } from './LearnerFormModal'

export function LearnerProfilePage() {
  const { learnerId } = useParams()
  const queryClient = useQueryClient()
  const [editOpen, setEditOpen] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [enrollOpen, setEnrollOpen] = useState(false)
  const [selectedInstructorId, setSelectedInstructorId] = useState('')
  const [selectedVehicleId, setSelectedVehicleId] = useState('')
  const [confirmAction, setConfirmAction] = useState(null)

  const learnerQuery = useQuery({
    queryKey: ['learner', learnerId],
    queryFn: () => fetchLearner(learnerId),
    enabled: Boolean(learnerId),
  })

  const enrollmentsQuery = useQuery({
    queryKey: ['learner-enrollments', learnerId],
    queryFn: () => fetchLearnerEnrollments(learnerId),
    enabled: Boolean(learnerId),
  })

  const recommendationsQuery = useQuery({
    queryKey: ['learner-recommendations', learnerId],
    queryFn: () => fetchLearnerRecommendations(learnerId),
    enabled: Boolean(learnerId) && assignOpen,
  })

  const docsQuery = useQuery({
    queryKey: ['learner-documents', learnerId],
    queryFn: () => listLearnerDocuments(learnerId, false),
    enabled: Boolean(learnerId),
  })

  const sigsQuery = useQuery({
    queryKey: ['learner-signatures', learnerId],
    queryFn: () => listLearnerSignatures(learnerId),
    enabled: Boolean(learnerId),
  })

  const theoryQuery = useQuery({
    queryKey: ['learner-theory-attempts', learnerId],
    queryFn: () => listLearnerTheoryAttempts(learnerId),
    enabled: Boolean(learnerId),
  })

  const licenceAppsQuery = useQuery({
    queryKey: ['licence-applications', { learner_id: learnerId }],
    queryFn: () => listLicenceApplications({ learner_id: learnerId }),
    enabled: Boolean(learnerId),
  })

  useEffect(() => {
    if (learnerQuery.data) {
      setSelectedInstructorId(learnerQuery.data.assigned_instructor_id ?? '')
      setSelectedVehicleId(learnerQuery.data.assigned_vehicle_id ?? '')
    }
  }, [learnerQuery.data, assignOpen])

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['learner', learnerId] })
    queryClient.invalidateQueries({ queryKey: ['learner-recommendations', learnerId] })
    queryClient.invalidateQueries({ queryKey: ['learner-enrollments', learnerId] })
    queryClient.invalidateQueries({ queryKey: ['enrollments'] })
    queryClient.invalidateQueries({ queryKey: ['learners'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const enrollMutation = useMutation({
    mutationFn: (payload) => createEnrollment(payload),
    onSuccess: (enrollment) => {
      toast.success(`Enrolled in ${enrollment.course?.name ?? 'course'}.`)
      setEnrollOpen(false)
      invalidate()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to enroll learner.')),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => updateLearner(id, payload),
    onSuccess: () => {
      toast.success('Learner profile updated.')
      setEditOpen(false)
      invalidate()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update learner profile.')),
  })

  const assignmentMutation = useMutation({
    mutationFn: (payload) => updateLearner(learnerId, payload),
    onSuccess: () => {
      toast.success('Instructor & vehicle assignment updated.')
      setAssignOpen(false)
      invalidate()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to save assignment.')),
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
  const recs = recommendationsQuery.data

  const handleSaveAssignment = () => {
    assignmentMutation.mutate({
      assigned_instructor_id: selectedInstructorId || null,
      assigned_vehicle_id: selectedVehicleId || null,
    })
  }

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
          {/* Assigned Instructor & Vehicle */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Assigned Instructor &amp; Vehicle
                </h3>
                <p className="text-xs text-slate-500">
                  Matched by vehicle type, shift window, and instructor gender preference.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {assignOpen
                  ? 'Cancel'
                  : learner.assigned_instructor || learner.assigned_vehicle
                    ? 'Change Assignment'
                    : 'Assign Resources'}
              </button>
            </div>

            {!assignOpen ? (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    <Users className="h-3.5 w-3.5" />
                    Instructor
                  </div>
                  {learner.assigned_instructor ? (
                    <div className="mt-2.5 space-y-1.5">
                      <p className="text-sm font-semibold text-slate-900">
                        {learner.assigned_instructor.full_name}
                      </p>
                      <p className="text-xs text-slate-600">
                        {learner.assigned_instructor.phone} ·{' '}
                        {formatLabel(learner.assigned_instructor.gender)}
                      </p>
                      <p className="text-xs text-slate-600">
                        Shift: {formatTime12Hour(learner.assigned_instructor.shift_start)} –{' '}
                        {formatTime12Hour(learner.assigned_instructor.shift_end)}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <QualificationBadge
                          qualification={learner.assigned_instructor.vehicle_qualification}
                        />
                        <InstructorStatusBadge status={learner.assigned_instructor.status} />
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">Not assigned yet.</p>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    <Car className="h-3.5 w-3.5" />
                    Training Vehicle
                  </div>
                  {learner.assigned_vehicle ? (
                    <div className="mt-2.5 space-y-1.5">
                      <p className="text-sm font-semibold text-slate-900">
                        {learner.assigned_vehicle.name}
                      </p>
                      <p className="font-mono text-xs font-medium text-slate-700">
                        {learner.assigned_vehicle.registration_number}
                      </p>
                      <p className="text-xs text-slate-600">
                        {learner.assigned_vehicle.model}
                        {learner.assigned_vehicle.is_dual_control ? ' · Dual Control' : ''}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <VehicleBadge vehicle={learner.assigned_vehicle.vehicle_type} />
                        <VehicleStatusBadge status={learner.assigned_vehicle.status} />
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">Not assigned yet.</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-4 rounded-lg border border-blue-200 bg-blue-50/40 p-4">
                {recommendationsQuery.isLoading ? (
                  <div className="flex items-center gap-2 py-4 text-sm text-slate-600">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    Finding matching available instructors &amp; vehicles...
                  </div>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="assign-instructor"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Instructor (Available &amp; qualified for {learner.preferred_vehicle})
                      </label>
                      <select
                        id="assign-instructor"
                        value={selectedInstructorId}
                        onChange={(e) => setSelectedInstructorId(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                      >
                        <option value="">— Unassigned —</option>
                        {(recs?.instructors ?? []).map((ins) => {
                          const tags = []
                          if (ins.is_perfect_match) tags.push('Best Match')
                          else {
                            if (ins.matches_shift) tags.push('Shift Match')
                            if (ins.matches_gender) tags.push('Gender Match')
                          }
                          const tagStr = tags.length ? ` [${tags.join(', ')}]` : ''
                          return (
                            <option key={ins.id} value={ins.id}>
                              {ins.full_name} ({formatLabel(ins.gender)},{' '}
                              {ins.vehicle_qualification}, {formatTime12Hour(ins.shift_start)}–
                              {formatTime12Hour(ins.shift_end)}){tagStr}
                            </option>
                          )
                        })}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="assign-vehicle"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Vehicle (Available {learner.preferred_vehicle})
                      </label>
                      <select
                        id="assign-vehicle"
                        value={selectedVehicleId}
                        onChange={(e) => setSelectedVehicleId(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                      >
                        <option value="">— Unassigned —</option>
                        {(recs?.vehicles ?? []).map((veh) => (
                          <option key={veh.id} value={veh.id}>
                            {veh.name} ({veh.registration_number}) — {veh.model}
                            {veh.is_dual_control ? ' [Dual Control]' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInstructorId('')
                          setSelectedVehicleId('')
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Clear Both
                      </button>
                      <button
                        type="button"
                        disabled={assignmentMutation.isPending}
                        onClick={handleSaveAssignment}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        {assignmentMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Save Assignment
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Course Enrollments */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Course Enrollments</h3>
                <p className="text-xs text-slate-500">
                  Active and historical course packages and lesson credits.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEnrollOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Enroll in Course
              </button>
            </div>

            {enrollmentsQuery.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading enrollments...
              </div>
            ) : !enrollmentsQuery.data || enrollmentsQuery.data.length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-sm text-slate-500">
                <BookOpen className="mx-auto mb-2 h-5 w-5 text-slate-400" />
                Not enrolled in any course yet.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {enrollmentsQuery.data.map((enr) => (
                  <Link
                    key={enr.id}
                    to={`/enrollments/${enr.id}`}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4 transition hover:border-blue-300 hover:bg-blue-50/30 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {enr.course?.name ?? 'Course'}
                        </p>
                        <EnrollmentStatusBadge status={enr.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Enrolled {formatDateIST(enr.enrollment_date)} · Fee: ₹
                        {Number(enr.agreed_price).toLocaleString('en-IN')} · {enr.duration_minutes}m lessons
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-sm font-semibold text-emerald-700">
                        {enr.available_lessons} available
                      </p>
                      <p className="text-xs text-slate-500">
                        {enr.remaining_lessons} rem / {enr.total_lessons} total
                        {enr.reserved_lessons > 0 ? ` (${enr.reserved_lessons} rsv)` : ''}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Training, Documents, Theory & Licence (Round 3) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="text-base font-semibold text-slate-900">
              Training, Documents &amp; Licence Status
            </h3>
            <p className="text-xs text-slate-500">
              Linked records from Lesson Progress, Documents, Theory Mock Tests, and Licence &amp; RTO.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 uppercase">
                    <FileText className="h-3.5 w-3.5 text-blue-600" /> Documents &amp; Signatures
                  </span>
                  <Link to={`/documents?learner_id=${learner.id}`} className="text-xs font-medium text-blue-600 hover:underline">
                    Manage
                  </Link>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  {(docsQuery.data || []).length} current docs · {(sigsQuery.data || []).length} signed agreements
                </p>
                {(docsQuery.data || []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {docsQuery.data.slice(0, 3).map((d) => (
                      <DocumentStatusBadge key={d.id} status={d.verification_status} />
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 uppercase">
                    <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" /> Theory Practice
                  </span>
                  <Link to="/theory" className="text-xs font-medium text-blue-600 hover:underline">
                    Open Tests
                  </Link>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  {(theoryQuery.data || []).length} mock test attempt(s)
                </p>
                {(theoryQuery.data || []).length > 0 && theoryQuery.data[0].score_percentage != null && (
                  <p className="mt-1 text-xs font-medium text-slate-800">
                    Latest score: {Number(theoryQuery.data[0].score_percentage).toFixed(0)}% ({theoryQuery.data[0].passed ? 'Passed' : 'Needs Practice'})
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 uppercase">
                    <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" /> Lesson Progress
                  </span>
                  {enrollmentsQuery.data?.[0] ? (
                    <Link to={`/progress?enrollment_id=${enrollmentsQuery.data[0].id}`} className="text-xs font-medium text-blue-600 hover:underline">
                      View Progress
                    </Link>
                  ) : (
                    <Link to="/progress" className="text-xs font-medium text-blue-600 hover:underline">Open</Link>
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  Skill ratings, instructor notes, simulator attendance, and readiness.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 uppercase">
                    <FileBadge2 className="h-3.5 w-3.5 text-rose-600" /> Licence &amp; RTO
                  </span>
                  <Link to={`/licences?new=1&learner_id=${learner.id}`} className="text-xs font-medium text-blue-600 hover:underline">
                    + New App
                  </Link>
                </div>
                {(licenceAppsQuery.data || []).length === 0 ? (
                  <p className="mt-2 text-xs text-slate-600">No licence application yet.</p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {licenceAppsQuery.data.map((app) => (
                      <Link key={app.id} to={`/licences/${app.id}`} className="flex items-center justify-between gap-2 text-xs hover:underline">
                        <span className="font-medium text-slate-800">{app.licence_category}</span>
                        <LicenceStatusBadge status={app.status} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Personal & Contact */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="text-base font-semibold text-slate-900">
              Personal &amp; Contact Information
            </h3>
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

      <EnrollLearnerModal
        open={enrollOpen}
        preselectedLearnerId={learner.id}
        isSubmitting={enrollMutation.isPending}
        onClose={() => setEnrollOpen(false)}
        onSubmit={(payload) => enrollMutation.mutate(payload)}
      />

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

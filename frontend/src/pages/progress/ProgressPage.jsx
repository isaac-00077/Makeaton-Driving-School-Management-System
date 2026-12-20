import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ClipboardCheck,
  Loader2,
  Plus,
  Search,
  Star,
} from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '../../components/EmptyState'
import { Modal } from '../../components/Modal'
import { ReadinessBadge, VehicleBadge } from '../../components/StatusBadge'
import { extractApiError } from '../../services/api'
import { fetchCourses } from '../../services/courses'
import { fetchEnrollments } from '../../services/enrollments'
import { fetchInstructors } from '../../services/instructors'
import { scheduleGet } from '../../services/lessons'
import {
  createEnrollmentReadiness,
  createTrainingSession,
  getEnrollmentProgress,
  listEnrollmentReadiness,
  listTrainingSessions,
  updateTrainingSession,
} from '../../services/progress'
import { listLearnerTheoryAttempts } from '../../services/theory'
import { formatDateIST } from '../../utils/format'
import { AssessmentModal } from './AssessmentModal'

const READINESS_OPTIONS = ['NOT_ASSESSED', 'NEEDS_PRACTICE', 'ALMOST_READY', 'READY']

export function ProgressPage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [courseFilter, setCourseFilter] = useState('')
  const [readinessFilter, setReadinessFilter] = useState('')

  const selectedEnrollmentId = searchParams.get('enrollment_id') || ''
  const [assessmentLesson, setAssessmentLesson] = useState(null)
  const [readinessModalOpen, setReadinessModalOpen] = useState(false)
  const [sessionModalOpen, setSessionModalOpen] = useState(false)

  const [readinessForm, setReadinessForm] = useState({
    assessed_by_instructor_id: '',
    readiness_status: 'NEEDS_PRACTICE',
    reason: '',
    recommended_additional_lessons: 0,
    notes: '',
  })

  const [sessionForm, setSessionForm] = useState({
    session_type: 'SIMULATOR',
    session_date: new Date().toISOString().slice(0, 10),
    duration_minutes: 45,
    instructor_id: '',
    attendance_status: 'PRESENT',
    completion_status: 'COMPLETED',
    notes: '',
  })

  const enrollmentsQuery = useQuery({
    queryKey: ['enrollments', { page: 1, page_size: 100 }],
    queryFn: () => fetchEnrollments({ page: 1, page_size: 100 }),
  })

  const coursesQuery = useQuery({
    queryKey: ['courses', { page: 1, page_size: 100 }],
    queryFn: () => fetchCourses({ page: 1, page_size: 100 }),
  })

  const instructorsQuery = useQuery({
    queryKey: ['instructors', { page: 1, page_size: 100 }],
    queryFn: () => fetchInstructors({ page: 1, page_size: 100 }),
  })

  const progressQuery = useQuery({
    queryKey: ['enrollment-progress', selectedEnrollmentId],
    queryFn: () => getEnrollmentProgress(selectedEnrollmentId),
    enabled: Boolean(selectedEnrollmentId),
  })

  const readinessHistoryQuery = useQuery({
    queryKey: ['enrollment-readiness', selectedEnrollmentId],
    queryFn: () => listEnrollmentReadiness(selectedEnrollmentId),
    enabled: Boolean(selectedEnrollmentId),
  })

  const trainingSessionsQuery = useQuery({
    queryKey: ['training-sessions', selectedEnrollmentId],
    queryFn: () => listTrainingSessions(selectedEnrollmentId),
    enabled: Boolean(selectedEnrollmentId),
  })

  const lessonsQuery = useQuery({
    queryKey: ['lessons', { enrollment_id: selectedEnrollmentId }],
    queryFn: () => scheduleGet('', { enrollment_id: selectedEnrollmentId, page_size: 100 }),
    enabled: Boolean(selectedEnrollmentId),
  })

  const theoryAttemptsQuery = useQuery({
    queryKey: ['learner-theory-attempts', progressQuery.data?.learner_id],
    queryFn: () => listLearnerTheoryAttempts(progressQuery.data.learner_id),
    enabled: Boolean(progressQuery.data?.learner_id),
  })

  const enrollments = useMemo(() => {
    const list = enrollmentsQuery.data?.items || []
    return list.filter((e) => {
      if (courseFilter && e.course_id !== courseFilter) return false
      if (search) {
        const q = search.toLowerCase()
        if (!`${e.learner_name || ''} ${e.course_name || ''}`.toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [enrollmentsQuery.data, courseFilter, search])

  const readinessMutation = useMutation({
    mutationFn: () =>
      createEnrollmentReadiness(selectedEnrollmentId, {
        ...readinessForm,
        recommended_additional_lessons: Number(readinessForm.recommended_additional_lessons || 0),
        notes: readinessForm.notes || null,
      }),
    onSuccess: () => {
      toast.success('Readiness assessment recorded.')
      setReadinessModalOpen(false)
      setReadinessForm((prev) => ({ ...prev, reason: '', notes: '' }))
      queryClient.invalidateQueries({ queryKey: ['enrollment-readiness', selectedEnrollmentId] })
      queryClient.invalidateQueries({ queryKey: ['enrollment-progress', selectedEnrollmentId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to record readiness.')),
  })

  const createSessionMutation = useMutation({
    mutationFn: () =>
      createTrainingSession(selectedEnrollmentId, {
        ...sessionForm,
        duration_minutes: Number(sessionForm.duration_minutes),
        instructor_id: sessionForm.instructor_id || null,
        notes: sessionForm.notes || null,
      }),
    onSuccess: () => {
      toast.success('Training session logged (no practical credits deducted).')
      setSessionModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['training-sessions', selectedEnrollmentId] })
      queryClient.invalidateQueries({ queryKey: ['enrollment-progress', selectedEnrollmentId] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to log training session.')),
  })

  const completeSessionMutation = useMutation({
    mutationFn: (sessionId) =>
      updateTrainingSession(sessionId, {
        attendance_status: 'PRESENT',
        completion_status: 'COMPLETED',
      }),
    onSuccess: () => {
      toast.success('Session marked completed.')
      queryClient.invalidateQueries({ queryKey: ['training-sessions', selectedEnrollmentId] })
      queryClient.invalidateQueries({ queryKey: ['enrollment-progress', selectedEnrollmentId] })
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const completedLessons = useMemo(() => {
    const items = lessonsQuery.data?.items || (Array.isArray(lessonsQuery.data) ? lessonsQuery.data : [])
    return items.filter((l) => l.status === 'COMPLETED')
  }, [lessonsQuery.data])

  const progress = progressQuery.data
  const readinessMatchesFilter =
    !readinessFilter ||
    !progress ||
    (progress.latest_readiness?.readiness_status || 'NOT_ASSESSED') === readinessFilter

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Lesson Progress &amp; Skill Assessments</h2>
          <p className="text-sm text-slate-500">
            Track actual completed lessons, skill ratings, instructor feedback, theory/simulator sessions, and test readiness.
          </p>
        </div>
      </div>

      {/* Filters + Enrollment picker */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs md:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search learner or course..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
          />
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
        >
          <option value="">All Courses</option>
          {(coursesQuery.data?.items || []).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={readinessFilter}
          onChange={(e) => setReadinessFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
        >
          <option value="">All Readiness Levels</option>
          {READINESS_OPTIONS.map((r) => (
            <option key={r} value={r}>{r.replaceAll('_', ' ')}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Enrollment list */}
        <aside className="rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-4">
          <div className="border-b border-slate-200 px-4 py-3">
            <h3 className="text-sm font-semibold text-slate-900">Select Enrollment ({enrollments.length})</h3>
          </div>
          {enrollmentsQuery.isLoading ? (
            <div className="flex items-center justify-center py-8 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading...
            </div>
          ) : enrollments.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">No enrollments match your filters.</div>
          ) : (
            <div className="max-h-[34rem] divide-y divide-slate-100 overflow-y-auto">
              {enrollments.map((enr) => {
                const active = enr.id === selectedEnrollmentId
                return (
                  <button
                    key={enr.id}
                    type="button"
                    onClick={() => setSearchParams({ enrollment_id: enr.id })}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition ${
                      active ? 'bg-blue-50 ring-1 ring-inset ring-blue-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {enr.learner_name || 'Learner'}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {enr.course_name || enr.vehicle_type} · {enr.remaining_lessons}/{enr.total_lessons} credits left
                      </p>
                    </div>
                    <VehicleBadge vehicle={enr.vehicle_type} />
                  </button>
                )
              })}
            </div>
          )}
        </aside>

        {/* Progress detail */}
        <section className="space-y-5 lg:col-span-8">
          {!selectedEnrollmentId ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10">
              <EmptyState
                icon={ClipboardCheck}
                title="Select an enrollment"
                description="Choose a learner enrollment from the left panel to review skill progress, lesson assessments, readiness, and simulator/theory attendance."
              />
            </div>
          ) : progressQuery.isLoading ? (
            <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading progress...
            </div>
          ) : progressQuery.isError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
              {extractApiError(progressQuery.error)}
            </div>
          ) : !readinessMatchesFilter ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Selected enrollment readiness does not match the active readiness filter.
            </div>
          ) : (
            <>
              {/* Header summary */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold text-slate-900">{progress.learner_name}</h3>
                      <VehicleBadge vehicle={progress.vehicle_type} />
                      <ReadinessBadge status={progress.latest_readiness?.readiness_status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-500">{progress.course_name}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      System suggestion (informational only):{' '}
                      <span className="font-medium text-slate-700">
                        {progress.suggested_readiness_indicator.replaceAll('_', ' ')}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setReadinessModalOpen(true)}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      Record Readiness
                    </button>
                    <button
                      type="button"
                      onClick={() => setSessionModalOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> Theory / Simulator
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">Completed Practical</p>
                    <p className="text-xl font-semibold text-emerald-700">
                      {progress.completed_practical_lessons} / {progress.total_allocated_lessons}
                    </p>
                    <p className="text-[10px] text-slate-400">From actual lesson status</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">Credits Consumed / Left</p>
                    <p className="text-xl font-semibold text-slate-900">
                      {progress.consumed_credits} / {progress.remaining_credits}
                    </p>
                    <p className="text-[10px] text-slate-400">{progress.reserved_credits} reserved · {progress.available_credits} free</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">Scheduled / Cancelled / No-show</p>
                    <p className="text-xl font-semibold text-slate-900">
                      {progress.scheduled_lessons} / {progress.cancelled_lessons + progress.cancelled_late_lessons} / {progress.no_show_lessons}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">Simulator / Theory</p>
                    <p className="text-xl font-semibold text-indigo-700">
                      {progress.simulator_sessions_completed}
                      {progress.simulator_sessions_entitled > 0 ? `/${progress.simulator_sessions_entitled}` : ''} · {progress.theory_sessions_completed}
                    </p>
                    <p className="text-[10px] text-slate-400">Simulator vs entitlement · Theory done</p>
                  </div>
                </div>
              </div>

              {/* Completed lessons needing/having assessments */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h4 className="mb-3 text-sm font-semibold text-slate-900">
                  Completed Practical Lessons ({completedLessons.length})
                </h4>
                {completedLessons.length === 0 ? (
                  <p className="text-xs text-slate-500">No completed practical lessons yet for this enrollment. Complete a lesson in Scheduling to add an assessment.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {completedLessons.map((lesson) => {
                      const hasAssmt = progress.assessments.some((a) => a.lesson_id === lesson.id)
                      return (
                        <div key={lesson.id} className="flex items-center justify-between py-2.5 text-sm">
                          <div>
                            <p className="font-medium text-slate-800">{formatDateIST(lesson.start_time)}</p>
                            <p className="text-xs text-slate-500">Instructor ID: {lesson.instructor_id?.slice(0, 8)}…</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAssessmentLesson(lesson)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                              hasAssmt
                                ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                : 'bg-blue-600 text-white hover:bg-blue-700'
                            }`}
                          >
                            {hasAssmt ? 'Edit Assessment' : 'Add Assessment'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Skill progress */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h4 className="mb-3 text-sm font-semibold text-slate-900">
                  Skill Ratings ({progress.latest_skills.length} assessed)
                </h4>
                {progress.latest_skills.length === 0 ? (
                  <p className="text-xs text-slate-500">No skills rated yet.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {progress.latest_skills.map((skill) => (
                      <div key={skill.skill_id} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-semibold text-slate-800">{skill.skill_name}</p>
                          <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-xs font-semibold ${
                            skill.needs_practice ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            <Star className="h-3 w-3 fill-current" />
                            {skill.latest_rating}/5
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full ${skill.needs_practice ? 'bg-amber-500' : 'bg-emerald-500'}`}
                            style={{ width: `${(skill.latest_rating / 5) * 100}%` }}
                          />
                        </div>
                        <p className="mt-1 text-[10px] text-slate-500">
                          Last rated {skill.last_assessed_date}
                          {skill.previous_rating != null && ` · prev ${skill.previous_rating}/5`}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Readiness history */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">Driving Test Readiness History</h4>
                  <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                    <AlertTriangle className="h-3 w-3" /> Separate from legal RTO eligibility
                  </span>
                </div>
                {(readinessHistoryQuery.data || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No instructor readiness record yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {readinessHistoryQuery.data.map((rec) => (
                      <div key={rec.id} className="rounded-lg border border-slate-100 p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <ReadinessBadge status={rec.readiness_status} />
                          <span className="text-xs text-slate-500">
                            {rec.assessment_date} · {rec.instructor_name || 'Instructor'}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-700">{rec.reason}</p>
                        {rec.recommended_additional_lessons > 0 && (
                          <p className="mt-1 text-[11px] font-medium text-amber-700">
                            Recommended additional lessons: {rec.recommended_additional_lessons}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Theory & Simulator sessions */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h4 className="mb-3 text-sm font-semibold text-slate-900">
                  Theory &amp; Simulator Sessions ({(trainingSessionsQuery.data || []).length})
                </h4>
                {(trainingSessionsQuery.data || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No theory or simulator sessions recorded yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {trainingSessionsQuery.data.map((s) => (
                      <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                        <div>
                          <span className="font-semibold text-slate-800">{s.session_type}</span>{' '}
                          <span className="text-slate-500">· {s.session_date} · {s.duration_minutes} min</span>
                          {s.notes && <p className="text-slate-500">{s.notes}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`rounded-full border px-2 py-0.5 font-medium ${
                            s.completion_status === 'COMPLETED'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}>
                            {s.completion_status}
                          </span>
                          {s.completion_status !== 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() => completeSessionMutation.mutate(s.id)}
                              className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-medium text-blue-700 hover:bg-blue-100"
                            >
                              Mark Done
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Assessment history + theory snapshot */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h4 className="mb-3 text-sm font-semibold text-slate-900">
                  Instructor Assessment Notes ({progress.assessments.length})
                </h4>
                {progress.assessments.length === 0 ? (
                  <p className="text-xs text-slate-500">No lesson assessments submitted yet.</p>
                ) : (
                  <div className="space-y-3">
                    {progress.assessments.map((a) => (
                      <div key={a.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            Overall {a.overall_rating}/5 · {a.instructor_name || 'Instructor'}
                          </span>
                          <span className="text-slate-500">{a.assessment_date}</span>
                        </div>
                        {a.observations && <p className="mt-1.5 text-slate-700"><b>Observations:</b> {a.observations}</p>}
                        {a.mistakes_and_improvements && <p className="mt-1 text-slate-700"><b>Improve:</b> {a.mistakes_and_improvements}</p>}
                        {a.next_lesson_recommendations && <p className="mt-1 text-slate-700"><b>Next:</b> {a.next_lesson_recommendations}</p>}
                        {a.safety_concerns && <p className="mt-1 text-red-700"><b>Safety:</b> {a.safety_concerns}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {Array.isArray(theoryAttemptsQuery.data) && theoryAttemptsQuery.data.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <h5 className="mb-2 text-xs font-semibold text-slate-700 uppercase">Learner Theory Practice Performance</h5>
                    <div className="flex flex-wrap gap-2">
                      {theoryAttemptsQuery.data.slice(0, 5).map((t) => (
                        <span key={t.id} className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                          t.passed === true
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : t.passed === false
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}>
                          {t.test_name}: {t.score_percentage != null ? `${Number(t.score_percentage).toFixed(0)}%` : t.status}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Assessment Modal */}
      <AssessmentModal
        open={Boolean(assessmentLesson)}
        onClose={() => setAssessmentLesson(null)}
        lesson={assessmentLesson}
        vehicleType={progress?.vehicle_type || 'CAR'}
      />

      {/* Readiness Modal */}
      <Modal
        open={readinessModalOpen}
        onClose={() => setReadinessModalOpen(false)}
        title="Record Driving Test Readiness"
        description="Instructor-assessed practical readiness (kept separate from legal RTO eligibility)."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            readinessMutation.mutate()
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Assessed By Instructor *</label>
            <select
              required
              value={readinessForm.assessed_by_instructor_id}
              onChange={(e) => setReadinessForm((p) => ({ ...p, assessed_by_instructor_id: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select instructor...</option>
              {(instructorsQuery.data?.items || []).map((inst) => (
                <option key={inst.id} value={inst.id}>{inst.full_name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Readiness Status *</label>
              <select
                value={readinessForm.readiness_status}
                onChange={(e) => setReadinessForm((p) => ({ ...p, readiness_status: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {READINESS_OPTIONS.map((r) => (
                  <option key={r} value={r}>{r.replaceAll('_', ' ')}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Recommended Extra Lessons</label>
              <input
                type="number"
                min={0}
                max={100}
                value={readinessForm.recommended_additional_lessons}
                onChange={(e) => setReadinessForm((p) => ({ ...p, recommended_additional_lessons: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Reason *</label>
            <textarea
              required
              rows={3}
              value={readinessForm.reason}
              onChange={(e) => setReadinessForm((p) => ({ ...p, reason: e.target.value }))}
              placeholder="Explain instructor readiness assessment..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Notes (optional)</label>
            <input
              type="text"
              value={readinessForm.notes}
              onChange={(e) => setReadinessForm((p) => ({ ...p, notes: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReadinessModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={readinessMutation.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">
              {readinessMutation.isPending ? 'Saving...' : 'Save Readiness'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Training Session Modal */}
      <Modal
        open={sessionModalOpen}
        onClose={() => setSessionModalOpen(false)}
        title="Log Theory / Simulator Session"
        description="Theory and simulator sessions do NOT deduct practical driving lesson credits."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            createSessionMutation.mutate()
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Session Type *</label>
              <select
                value={sessionForm.session_type}
                onChange={(e) => setSessionForm((p) => ({ ...p, session_type: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="SIMULATOR">Simulator</option>
                <option value="THEORY">Theory</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Date *</label>
              <input
                type="date"
                required
                value={sessionForm.session_date}
                onChange={(e) => setSessionForm((p) => ({ ...p, session_date: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Duration (min) *</label>
              <input
                type="number"
                required
                min={10}
                max={480}
                value={sessionForm.duration_minutes}
                onChange={(e) => setSessionForm((p) => ({ ...p, duration_minutes: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
              <select
                value={sessionForm.completion_status}
                onChange={(e) =>
                  setSessionForm((p) => ({
                    ...p,
                    completion_status: e.target.value,
                    attendance_status: e.target.value === 'COMPLETED' ? 'PRESENT' : 'PENDING',
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="COMPLETED">Completed (Present)</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Instructor (optional)</label>
            <select
              value={sessionForm.instructor_id}
              onChange={(e) => setSessionForm((p) => ({ ...p, instructor_id: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Not assigned</option>
              {(instructorsQuery.data?.items || []).map((inst) => (
                <option key={inst.id} value={inst.id}>{inst.full_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Notes</label>
            <input
              type="text"
              value={sessionForm.notes}
              onChange={(e) => setSessionForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="e.g., Simulator session #1 — steering & clutch drills"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSessionModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={createSessionMutation.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">
              {createSessionMutation.isPending ? 'Saving...' : 'Log Session'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

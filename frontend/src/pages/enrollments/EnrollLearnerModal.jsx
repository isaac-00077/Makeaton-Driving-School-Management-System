import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Loader2, ShieldAlert } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { PricingTypeBadge, VehicleBadge } from '../../components/StatusBadge'
import { fetchCourses } from '../../services/courses'
import { fetchLearners } from '../../services/learners'

export function EnrollLearnerModal({
  open,
  preselectedLearnerId = '',
  isSubmitting,
  onClose,
  onSubmit,
}) {
  const [learnerId, setLearnerId] = useState(preselectedLearnerId)
  const [courseId, setCourseId] = useState('')
  const [lessonQuantity, setLessonQuantity] = useState('5')
  const [holdsDrivingLicence, setHoldsDrivingLicence] = useState(false)
  const [enrollmentDate, setEnrollmentDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')
  const [validationError, setValidationError] = useState(null)

  const learnersQuery = useQuery({
    queryKey: ['learners', { page: 1, page_size: 100 }],
    queryFn: () => fetchLearners({ page: 1, page_size: 100 }),
    enabled: open,
  })

  const coursesQuery = useQuery({
    queryKey: ['courses', { is_active: true }],
    queryFn: () => fetchCourses({ is_active: true, page_size: 100 }),
    enabled: open,
  })

  useEffect(() => {
    if (!open) return
    setLearnerId(preselectedLearnerId || '')
    setCourseId('')
    setLessonQuantity('5')
    setHoldsDrivingLicence(false)
    setEnrollmentDate(new Date().toISOString().slice(0, 10))
    setNotes('')
    setValidationError(null)
  }, [open, preselectedLearnerId])

  const courses = coursesQuery.data?.items ?? []
  const learners = learnersQuery.data?.items ?? []
  const selectedCourse = courses.find((c) => c.id === courseId) || null
  const isPerLesson = selectedCourse?.pricing_type === 'PER_LESSON'

  const parsedQty = Number(lessonQuantity)
  const feePreview = selectedCourse
    ? isPerLesson
      ? Number(selectedCourse.price) * (Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0)
      : Number(selectedCourse.price)
    : 0
  const lessonPreview = selectedCourse
    ? isPerLesson
      ? Number.isFinite(parsedQty) && parsedQty > 0
        ? parsedQty
        : 0
      : selectedCourse.total_lessons ?? 0
    : 0

  const handleFormSubmit = (e) => {
    e.preventDefault()
    setValidationError(null)
    if (!learnerId) return setValidationError('Please select a learner.')
    if (!courseId) return setValidationError('Please select a course.')
    if (isPerLesson && (!Number.isInteger(parsedQty) || parsedQty <= 0)) {
      return setValidationError('Enter a positive whole number of lessons to purchase.')
    }
    if (selectedCourse?.requires_driving_licence && !holdsDrivingLicence) {
      return setValidationError(
        'Please confirm the learner holds an existing permanent driving licence.'
      )
    }

    onSubmit({
      learner_id: learnerId,
      course_id: courseId,
      lesson_quantity: isPerLesson ? parsedQty : null,
      holds_driving_licence: holdsDrivingLicence,
      enrollment_date: enrollmentDate || null,
      notes: notes.trim() || null,
    })
  }

  return (
    <Modal
      open={open}
      onClose={isSubmitting ? () => {} : onClose}
      title="Enroll Learner"
      description="Select an existing learner and active course. Terms and lesson credits are snapshotted at enrollment time."
    >
      <form onSubmit={handleFormSubmit} className="space-y-4">
        {validationError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {validationError}
          </div>
        )}

        <div>
          <label htmlFor="enr-learner" className="block text-sm font-medium text-slate-700">
            Learner <span className="text-red-500">*</span>
          </label>
          <select
            id="enr-learner"
            value={learnerId}
            disabled={Boolean(preselectedLearnerId)}
            onChange={(e) => setLearnerId(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:bg-slate-100"
          >
            <option value="">Select a learner...</option>
            {learners.map((l) => (
              <option key={l.id} value={l.id}>
                {l.full_name} ({l.phone}) — {l.preferred_vehicle} [{l.status}]
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="enr-course" className="block text-sm font-medium text-slate-700">
            Active Course <span className="text-red-500">*</span>
          </label>
          <select
            id="enr-course"
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value)
              setHoldsDrivingLicence(false)
            }}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          >
            <option value="">Select a course...</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — ₹{Number(c.price).toLocaleString('en-IN')}{' '}
                {c.pricing_type === 'PER_LESSON' ? '/ lesson' : `(${c.total_lessons} lessons)`}
              </option>
            ))}
          </select>
        </div>

        {selectedCourse && (
          <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <VehicleBadge vehicle={selectedCourse.vehicle_type} />
                <PricingTypeBadge pricingType={selectedCourse.pricing_type} />
                <span className="text-xs text-slate-600">
                  {selectedCourse.duration_minutes} min / lesson
                </span>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Fee Preview (unpaid)</p>
                <p className="text-lg font-bold text-slate-900">
                  ₹{feePreview.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
              <span className="font-medium text-blue-800">
                Credits to allocate: {lessonPreview} lesson(s)
              </span>
              {selectedCourse.includes_pickup && (
                <span className="inline-flex items-center gap-1"><Check className="h-3 w-3 text-emerald-600" />Pickup</span>
              )}
              {selectedCourse.includes_theory && (
                <span className="inline-flex items-center gap-1"><Check className="h-3 w-3 text-emerald-600" />Theory</span>
              )}
              {selectedCourse.simulator_sessions > 0 && (
                <span className="inline-flex items-center gap-1"><Check className="h-3 w-3 text-emerald-600" />{selectedCourse.simulator_sessions} simulator</span>
              )}
              {selectedCourse.includes_licence_service && (
                <span className="inline-flex items-center gap-1"><Check className="h-3 w-3 text-emerald-600" />Licence svc</span>
              )}
              {selectedCourse.includes_rto_booking && (
                <span className="inline-flex items-center gap-1"><Check className="h-3 w-3 text-emerald-600" />RTO booking</span>
              )}
              {selectedCourse.includes_test_vehicle && (
                <span className="inline-flex items-center gap-1"><Check className="h-3 w-3 text-emerald-600" />Test car</span>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {isPerLesson && (
            <div>
              <label htmlFor="enr-qty" className="block text-sm font-medium text-slate-700">
                Lessons to Purchase <span className="text-red-500">*</span>
              </label>
              <input
                id="enr-qty"
                type="number"
                min="1"
                step="1"
                value={lessonQuantity}
                onChange={(e) => setLessonQuantity(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="enr-date" className="block text-sm font-medium text-slate-700">
              Enrollment Date
            </label>
            <input
              id="enr-date"
              type="date"
              value={enrollmentDate}
              onChange={(e) => setEnrollmentDate(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>
        </div>

        {selectedCourse?.requires_driving_licence && (
          <label className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <input
              type="checkbox"
              checked={holdsDrivingLicence}
              onChange={(e) => setHoldsDrivingLicence(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-amber-400 text-amber-600"
            />
            <span>
              <ShieldAlert className="mr-1 inline h-4 w-4" />
              I confirm this learner holds an existing <strong>permanent driving licence</strong>{' '}
              (a learner licence is not sufficient). Self-declared; not verified against government RTO records.
            </span>
          </label>
        )}

        <div>
          <label htmlFor="enr-notes" className="block text-sm font-medium text-slate-700">
            Notes
          </label>
          <textarea
            id="enr-notes"
            rows={2}
            placeholder="Optional enrollment notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !selectedCourse || !learnerId}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Confirm Enrollment
          </button>
        </div>
      </form>
    </Modal>
  )
}

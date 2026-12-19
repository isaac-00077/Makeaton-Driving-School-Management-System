import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpen,
  Check,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  ShieldAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '../../components/EmptyState'
import { PricingTypeBadge, VehicleBadge } from '../../components/StatusBadge'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { extractApiError } from '../../services/api'
import {
  activateCourse,
  createCourse,
  deactivateCourse,
  fetchCourses,
  updateCourse,
} from '../../services/courses'
import { CourseFormModal } from './CourseFormModal'

export function CoursesPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [vehicleFilter, setVehicleFilter] = useState('')
  const [pricingFilter, setPricingFilter] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingCourse, setEditingCourse] = useState(null)

  const debouncedSearch = useDebouncedValue(search, 300)

  const coursesQuery = useQuery({
    queryKey: [
      'courses',
      {
        search: debouncedSearch,
        vehicle_type: vehicleFilter,
        pricing_type: pricingFilter,
        is_active: activeFilter,
      },
    ],
    queryFn: () =>
      fetchCourses({
        search: debouncedSearch,
        vehicle_type: vehicleFilter,
        pricing_type: pricingFilter,
        is_active: activeFilter === '' ? undefined : activeFilter === 'true',
      }),
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['courses'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const createMutation = useMutation({
    mutationFn: (payload) => createCourse(payload),
    onSuccess: (course) => {
      toast.success(`Course '${course.name}' created.`)
      setFormOpen(false)
      setEditingCourse(null)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to create course.')),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => updateCourse(id, payload),
    onSuccess: (course) => {
      toast.success(`Course '${course.name}' updated.`)
      setFormOpen(false)
      setEditingCourse(null)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update course.')),
  })

  const toggleMutation = useMutation({
    mutationFn: (course) => (course.is_active ? deactivateCourse(course.id) : activateCourse(course.id)),
    onSuccess: (course) => {
      toast.success(`${course.name} ${course.is_active ? 'activated' : 'deactivated'}.`)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update course status.')),
  })

  const courses = coursesQuery.data?.items ?? []

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Courses</h2>
          <p className="text-sm text-slate-500">
            Manage driving school course packages, benefits, durations, and extra lesson pricing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingCourse(null)
            setFormOpen(true)
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Add Course
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search course name or code..."
            className="block w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>
        <select
          value={vehicleFilter}
          onChange={(e) => setVehicleFilter(e.target.value)}
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Vehicles</option>
          <option value="CAR">Car</option>
          <option value="SCOOTER">Scooter</option>
        </select>
        <select
          value={pricingFilter}
          onChange={(e) => setPricingFilter(e.target.value)}
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Pricing Types</option>
          <option value="PACKAGE">Package</option>
          <option value="PER_LESSON">Per Lesson</option>
        </select>
        <select
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value)}
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      {/* Catalogue Grid */}
      {coursesQuery.isLoading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
          Loading courses...
        </div>
      ) : coursesQuery.isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-600">
          {extractApiError(coursesQuery.error, 'Failed to load courses.')}
        </div>
      ) : courses.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <EmptyState
            icon={BookOpen}
            title="No courses found"
            description="Try adjusting your filters or create a new driving course."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {courses.map((course) => {
            const benefits = []
            if (course.includes_pickup) benefits.push('Home pickup')
            if (course.includes_theory) benefits.push('Theory & road signs')
            if (course.simulator_sessions > 0)
              benefits.push(`${course.simulator_sessions} simulator session(s)`)
            if (course.includes_licence_service) benefits.push('Licence assistance')
            if (course.includes_rto_booking) benefits.push('RTO test booking')
            if (course.includes_test_vehicle) benefits.push('School car for test')

            return (
              <div
                key={course.id}
                className={`flex flex-col justify-between rounded-xl border bg-white p-6 shadow-xs transition ${
                  course.is_active ? 'border-slate-200 hover:border-blue-300' : 'border-slate-200 opacity-75'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {course.code}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            course.is_active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {course.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-lg font-semibold text-slate-900">{course.name}</h3>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-slate-900">
                        ₹{Number(course.price).toLocaleString('en-IN')}
                      </p>
                      <p className="text-xs text-slate-500">
                        {course.pricing_type === 'PACKAGE' ? 'package fee' : 'per lesson'}
                      </p>
                    </div>
                  </div>

                  {course.description && (
                    <p className="mt-3 text-sm text-slate-600">{course.description}</p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <VehicleBadge vehicle={course.vehicle_type} />
                    <PricingTypeBadge pricingType={course.pricing_type} />
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      <Clock className="h-3.5 w-3.5" />
                      {course.total_lessons
                        ? `${course.total_lessons} × ${course.duration_minutes} min`
                        : `Flexible × ${course.duration_minutes} min`}
                    </span>
                    {course.extra_lesson_price != null && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        Extra: ₹{Number(course.extra_lesson_price).toLocaleString('en-IN')}/lesson
                      </span>
                    )}
                  </div>

                  {course.requires_driving_licence && (
                    <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Requires existing permanent driving licence
                    </div>
                  )}

                  {benefits.length > 0 && (
                    <ul className="mt-4 grid grid-cols-1 gap-1.5 text-xs text-slate-700 sm:grid-cols-2">
                      {benefits.map((b) => (
                        <li key={b} className="inline-flex items-center gap-1.5">
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          {b}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => toggleMutation.mutate(course)}
                    disabled={toggleMutation.isPending}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
                      course.is_active
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {course.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCourse(course)
                      setFormOpen(true)
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <CourseFormModal
        open={formOpen}
        course={editingCourse}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onClose={() => {
          setFormOpen(false)
          setEditingCourse(null)
        }}
        onSubmitCreate={(payload) => createMutation.mutate(payload)}
        onSubmitUpdate={(id, payload) => updateMutation.mutate({ id, payload })}
      />
    </div>
  )
}

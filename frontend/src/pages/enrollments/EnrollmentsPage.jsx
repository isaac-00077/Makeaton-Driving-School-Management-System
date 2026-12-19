import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { ClipboardList, Eye, Loader2, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '../../components/EmptyState'
import { Pagination } from '../../components/Pagination'
import { EnrollmentStatusBadge, VehicleBadge } from '../../components/StatusBadge'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { extractApiError } from '../../services/api'
import { fetchCourses } from '../../services/courses'
import { createEnrollment, fetchEnrollments } from '../../services/enrollments'
import { formatDateIST } from '../../utils/format'
import { EnrollLearnerModal } from './EnrollLearnerModal'

export function EnrollmentsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [courseFilter, setCourseFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 10
  const [enrollModalOpen, setEnrollModalOpen] = useState(false)

  const debouncedSearch = useDebouncedValue(search, 300)

  const coursesQuery = useQuery({
    queryKey: ['courses', { page: 1, page_size: 100 }],
    queryFn: () => fetchCourses({ page: 1, page_size: 100 }),
  })

  const enrollmentsQuery = useQuery({
    queryKey: [
      'enrollments',
      {
        search: debouncedSearch,
        course_id: courseFilter,
        status: statusFilter,
        page,
        page_size: pageSize,
      },
    ],
    queryFn: () =>
      fetchEnrollments({
        search: debouncedSearch,
        course_id: courseFilter,
        status: statusFilter,
        page,
        page_size: pageSize,
      }),
    placeholderData: (previous) => previous,
  })

  const createMutation = useMutation({
    mutationFn: (payload) => createEnrollment(payload),
    onSuccess: (enrollment) => {
      setEnrollModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['enrollments'] })
      queryClient.invalidateQueries({ queryKey: ['learner-enrollments'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
      toast.success(
        `${enrollment.learner?.full_name ?? 'Learner'} enrolled in ${enrollment.course?.name ?? 'course'}.`,
        {
          action: {
            label: 'View Details',
            onClick: () => navigate(`/enrollments/${enrollment.id}`),
          },
        }
      )
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to enroll learner.')),
  })

  const items = enrollmentsQuery.data?.items ?? []
  const total = enrollmentsQuery.data?.total ?? 0
  const courses = coursesQuery.data?.items ?? []

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Enrollments</h2>
          <p className="text-sm text-slate-500">
            Track learner course enrollments, agreed fees, and practical lesson credit balances.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEnrollModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Enroll Learner
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search learner, phone, or course..."
            className="block w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>

        <select
          value={courseFilter}
          onChange={(e) => {
            setCourseFilter(e.target.value)
            setPage(1)
          }}
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {enrollmentsQuery.isLoading ? (
          <div className="flex items-center justify-center py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
            Loading enrollments...
          </div>
        ) : enrollmentsQuery.isError ? (
          <div className="px-6 py-12 text-center text-sm text-red-600">
            {extractApiError(enrollmentsQuery.error, 'Failed to load enrollments.')}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No enrollments found"
            description={
              search || courseFilter || statusFilter
                ? 'Try clearing your search or filters.'
                : 'Enroll an existing learner into one of your active courses.'
            }
            action={
              !(search || courseFilter || statusFilter) ? (
                <button
                  type="button"
                  onClick={() => setEnrollModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  Enroll Learner
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Learner</th>
                    <th className="px-4 py-3">Course</th>
                    <th className="px-4 py-3">Agreed Fee</th>
                    <th className="px-4 py-3">Credits (Avail / Rem / Total)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Enrolled</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {items.map((enr) => (
                    <tr key={enr.id} className="transition hover:bg-slate-50/80">
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/learners/${enr.learner_id}`}
                          className="font-medium text-slate-900 hover:text-blue-600"
                        >
                          {enr.learner?.full_name ?? '—'}
                        </Link>
                        <p className="text-xs text-slate-500">{enr.learner?.phone ?? ''}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-900">{enr.course?.name ?? '—'}</p>
                        <div className="mt-1 flex items-center gap-2">
                          <VehicleBadge vehicle={enr.vehicle_type} />
                          <span className="text-xs text-slate-500">{enr.duration_minutes}m</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900 whitespace-nowrap">
                        ₹{Number(enr.agreed_price).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-semibold text-emerald-700">{enr.available_lessons}</span>
                        <span className="text-slate-400"> / </span>
                        <span className="text-slate-700">{enr.remaining_lessons}</span>
                        <span className="text-slate-400"> / </span>
                        <span className="text-slate-700">{enr.total_lessons}</span>
                        {enr.reserved_lessons > 0 && (
                          <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">
                            {enr.reserved_lessons} rsv
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <EnrollmentStatusBadge status={enr.status} />
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateIST(enr.enrollment_date)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          to={`/enrollments/${enr.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          </>
        )}
      </div>

      <EnrollLearnerModal
        open={enrollModalOpen}
        isSubmitting={createMutation.isPending}
        onClose={() => setEnrollModalOpen(false)}
        onSubmit={(payload) => createMutation.mutate(payload)}
      />
    </div>
  )
}

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Pencil, Plus, Search, UserCheck } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '../../components/EmptyState'
import { InstructorStatusBadge, QualificationBadge } from '../../components/StatusBadge'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { extractApiError } from '../../services/api'
import {
  createInstructor,
  fetchInstructors,
  updateInstructor,
} from '../../services/instructors'
import { formatLabel, formatTime12Hour } from '../../utils/format'
import { InstructorFormModal } from './InstructorFormModal'

export function InstructorsPage() {
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [qualificationFilter, setQualificationFilter] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingInstructor, setEditingInstructor] = useState(null)

  const debouncedSearch = useDebouncedValue(search, 300)

  const instructorsQuery = useQuery({
    queryKey: [
      'instructors',
      {
        search: debouncedSearch,
        status: statusFilter,
        vehicle_qualification: qualificationFilter,
      },
    ],
    queryFn: () =>
      fetchInstructors({
        search: debouncedSearch,
        status: statusFilter,
        vehicle_qualification: qualificationFilter,
      }),
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['instructors'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const createMutation = useMutation({
    mutationFn: (payload) => createInstructor(payload),
    onSuccess: (instructor) => {
      toast.success(`${instructor.full_name} added to instructors.`)
      setFormOpen(false)
      setEditingInstructor(null)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to add instructor.')),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => updateInstructor(id, payload),
    onSuccess: (instructor) => {
      toast.success(`${instructor.full_name} updated.`)
      setFormOpen(false)
      setEditingInstructor(null)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update instructor.')),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => updateInstructor(id, { status }),
    onSuccess: (instructor) => {
      toast.success(`${instructor.full_name} marked as ${formatLabel(instructor.status)}.`)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update availability.')),
  })

  const items = instructorsQuery.data ?? []

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Instructors</h2>
          <p className="text-sm text-slate-500">
            Manage driving instructors, vehicle qualifications, shift timings, and availability.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingInstructor(null)
            setFormOpen(true)
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Add Instructor
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or phone..."
            aria-label="Search instructors"
            className="block w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>

        <select
          value={qualificationFilter}
          onChange={(e) => setQualificationFilter(e.target.value)}
          aria-label="Filter by vehicle qualification"
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Qualifications</option>
          <option value="CAR">Car (incl. Both)</option>
          <option value="SCOOTER">Scooter (incl. Both)</option>
          <option value="BOTH">Both Only</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="AVAILABLE">Available</option>
          <option value="ON_LEAVE">On Leave</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {instructorsQuery.isLoading ? (
          <div className="flex items-center justify-center py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
            Loading instructors...
          </div>
        ) : instructorsQuery.isError ? (
          <div className="px-6 py-12 text-center text-sm text-red-600">
            {extractApiError(instructorsQuery.error, 'Failed to load instructors.')}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={UserCheck}
            title="No instructors found"
            description={
              search || statusFilter || qualificationFilter
                ? 'Try clearing your search or filters.'
                : 'Add your first driving instructor to get started.'
            }
            action={
              !(search || statusFilter || qualificationFilter) ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingInstructor(null)
                    setFormOpen(true)
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  Add Instructor
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Instructor</th>
                  <th className="px-4 py-3">Gender</th>
                  <th className="px-4 py-3">Qualification</th>
                  <th className="px-4 py-3">Shift (IST)</th>
                  <th className="px-4 py-3">Hourly Rate</th>
                  <th className="px-4 py-3">Availability</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {items.map((instructor) => (
                  <tr key={instructor.id} className="transition hover:bg-slate-50/80">
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{instructor.full_name}</p>
                      <p className="text-xs text-slate-500">{instructor.phone}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {formatLabel(instructor.gender)}
                    </td>
                    <td className="px-4 py-3.5">
                      <QualificationBadge qualification={instructor.vehicle_qualification} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                      {formatTime12Hour(instructor.shift_start)} –{' '}
                      {formatTime12Hour(instructor.shift_end)}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-900 whitespace-nowrap">
                      ₹{Number(instructor.hourly_rate).toFixed(2)}/hr
                    </td>
                    <td className="px-4 py-3.5">
                      <InstructorStatusBadge status={instructor.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <select
                          value={instructor.status}
                          disabled={statusMutation.isPending}
                          aria-label={`Change availability for ${instructor.full_name}`}
                          onChange={(e) =>
                            statusMutation.mutate({
                              id: instructor.id,
                              status: e.target.value,
                            })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:opacity-60"
                        >
                          <option value="AVAILABLE">Available</option>
                          <option value="ON_LEAVE">On Leave</option>
                          <option value="INACTIVE">Inactive</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingInstructor(instructor)
                            setFormOpen(true)
                          }}
                          title="Edit instructor"
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <InstructorFormModal
        open={formOpen}
        instructor={editingInstructor}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onClose={() => {
          setFormOpen(false)
          setEditingInstructor(null)
        }}
        onSubmitCreate={(payload) => createMutation.mutate(payload)}
        onSubmitUpdate={(id, payload) => updateMutation.mutate({ id, payload })}
      />
    </div>
  )
}

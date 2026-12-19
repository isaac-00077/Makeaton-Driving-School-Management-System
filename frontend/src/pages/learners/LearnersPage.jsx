import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  Eye,
  GraduationCap,
  Loader2,
  Pencil,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EmptyState } from '../../components/EmptyState'
import { Pagination } from '../../components/Pagination'
import { LearnerStatusBadge, VehicleBadge } from '../../components/StatusBadge'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { extractApiError } from '../../services/api'
import {
  createLearner,
  deactivateLearner,
  fetchLearners,
  reactivateLearner,
  updateLearner,
} from '../../services/learners'
import { formatDateIST } from '../../utils/format'
import { LearnerFormModal } from './LearnerFormModal'

export function LearnersPage() {
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [vehicleFilter, setVehicleFilter] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 10

  const [formOpen, setFormOpen] = useState(false)
  const [editingLearner, setEditingLearner] = useState(null)
  const [statusTarget, setStatusTarget] = useState(null)

  const debouncedSearch = useDebouncedValue(search, 300)

  const learnersQuery = useQuery({
    queryKey: [
      'learners',
      {
        search: debouncedSearch,
        status: statusFilter,
        vehicle_type: vehicleFilter,
        page,
        page_size: pageSize,
      },
    ],
    queryFn: () =>
      fetchLearners({
        search: debouncedSearch,
        status: statusFilter,
        vehicle_type: vehicleFilter,
        page,
        page_size: pageSize,
      }),
    placeholderData: (previous) => previous,
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['learners'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const createMutation = useMutation({
    mutationFn: (payload) => createLearner(payload),
    onSuccess: (learner) => {
      toast.success(`${learner.full_name} registered successfully.`)
      setFormOpen(false)
      setEditingLearner(null)
      setPage(1)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to register learner.')),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => updateLearner(id, payload),
    onSuccess: () => {
      toast.success('Learner profile updated.')
      setFormOpen(false)
      setEditingLearner(null)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update learner.')),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, action }) =>
      action === 'deactivate' ? deactivateLearner(id) : reactivateLearner(id),
    onSuccess: (learner, vars) => {
      toast.success(
        vars.action === 'deactivate'
          ? `${learner.full_name} deactivated.`
          : `${learner.full_name} reactivated.`
      )
      setStatusTarget(null)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update learner status.')),
  })

  const items = learnersQuery.data?.items ?? []
  const total = learnersQuery.data?.total ?? 0

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Learners</h2>
          <p className="text-sm text-slate-500">
            Manage registered learners from both enquiry conversions and direct registrations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingLearner(null)
            setFormOpen(true)
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
        >
          <UserPlus className="h-4 w-4" />
          Add Learner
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
            placeholder="Search name or phone..."
            aria-label="Search learners"
            className="block w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>

        <select
          value={vehicleFilter}
          onChange={(e) => {
            setVehicleFilter(e.target.value)
            setPage(1)
          }}
          aria-label="Filter by vehicle"
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Vehicles</option>
          <option value="CAR">Car</option>
          <option value="SCOOTER">Scooter</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
          aria-label="Filter by status"
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {learnersQuery.isLoading ? (
          <div className="flex items-center justify-center py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
            Loading learners...
          </div>
        ) : learnersQuery.isError ? (
          <div className="px-6 py-12 text-center text-sm text-red-600">
            {extractApiError(learnersQuery.error, 'Failed to load learners.')}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="No learners found"
            description={
              search || statusFilter || vehicleFilter
                ? 'Try clearing your search or filters.'
                : 'Convert an enquiry or register a learner directly.'
            }
            action={
              !(search || statusFilter || vehicleFilter) ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLearner(null)
                    setFormOpen(true)
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <UserPlus className="h-4 w-4" />
                  Add Learner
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
                    <th className="px-4 py-3">Vehicle</th>
                    <th className="px-4 py-3">Assigned Resources</th>
                    <th className="px-4 py-3">Origin</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Registered</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {items.map((learner) => (
                    <tr key={learner.id} className="transition hover:bg-slate-50/80">
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/learners/${learner.id}`}
                          className="font-medium text-slate-900 hover:text-blue-600"
                        >
                          {learner.full_name}
                        </Link>
                        <p className="text-xs text-slate-500">{learner.phone}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <VehicleBadge vehicle={learner.preferred_vehicle} />
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {learner.assigned_instructor || learner.assigned_vehicle ? (
                          <div className="space-y-0.5 text-xs">
                            <p className="font-medium text-slate-800">
                              {learner.assigned_instructor?.full_name ?? 'No instructor'}
                            </p>
                            <p className="text-slate-500">
                              {learner.assigned_vehicle
                                ? `${learner.assigned_vehicle.name} (${learner.assigned_vehicle.registration_number})`
                                : 'No vehicle'}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          {learner.enquiry_id ? 'From Enquiry' : 'Direct'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <LearnerStatusBadge status={learner.status} />
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateIST(learner.created_at)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/learners/${learner.id}`}
                            title="View profile"
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLearner(learner)
                              setFormOpen(true)
                            }}
                            title="Edit profile"
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {learner.status === 'ACTIVE' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setStatusTarget({ learner, action: 'deactivate' })
                              }
                              title="Deactivate learner"
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-amber-50 hover:text-amber-700"
                            >
                              <UserMinus className="h-4 w-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setStatusTarget({ learner, action: 'reactivate' })
                              }
                              title="Reactivate learner"
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-700"
                            >
                              <UserCheck className="h-4 w-4" />
                            </button>
                          )}
                        </div>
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

      {/* Create / Edit Modal */}
      <LearnerFormModal
        open={formOpen}
        learner={editingLearner}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onClose={() => {
          setFormOpen(false)
          setEditingLearner(null)
        }}
        onSubmitCreate={(payload) => createMutation.mutate(payload)}
        onSubmitUpdate={(id, payload) => updateMutation.mutate({ id, payload })}
      />

      {/* Deactivate / Reactivate Confirmation */}
      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={
          statusTarget?.action === 'deactivate'
            ? 'Deactivate Learner'
            : 'Reactivate Learner'
        }
        description={
          statusTarget
            ? statusTarget.action === 'deactivate'
              ? `Deactivate ${statusTarget.learner.full_name}? Their historical profile and enquiry link will be preserved and can be reactivated anytime.`
              : `Reactivate ${statusTarget.learner.full_name}'s learner profile?`
            : ''
        }
        confirmLabel={
          statusTarget?.action === 'deactivate' ? 'Deactivate' : 'Reactivate'
        }
        variant={statusTarget?.action === 'deactivate' ? 'danger' : 'primary'}
        isLoading={statusMutation.isPending}
        onConfirm={() => {
          if (statusTarget && !statusMutation.isPending) {
            statusMutation.mutate({
              id: statusTarget.learner.id,
              action: statusTarget.action,
            })
          }
        }}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  )
}

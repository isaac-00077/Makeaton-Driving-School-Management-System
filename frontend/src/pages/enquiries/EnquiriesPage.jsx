import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  Ban,
  Eye,
  Loader2,
  MessageSquarePlus,
  Pencil,
  Plus,
  Search,
  UserCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EmptyState } from '../../components/EmptyState'
import { Modal } from '../../components/Modal'
import { Pagination } from '../../components/Pagination'
import {
  EnquiryStatusBadge,
  SourceBadge,
  VehicleBadge,
} from '../../components/StatusBadge'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { extractApiError } from '../../services/api'
import {
  convertEnquiry,
  createEnquiry,
  fetchEnquiries,
  updateEnquiry,
} from '../../services/enquiries'
import { formatDateTimeIST, formatLabel, formatTime12Hour } from '../../utils/format'
import { EnquiryFormModal } from './EnquiryFormModal'

export function EnquiriesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [vehicleFilter, setVehicleFilter] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 10

  const [formOpen, setFormOpen] = useState(false)
  const [editingEnquiry, setEditingEnquiry] = useState(null)
  const [viewingEnquiry, setViewingEnquiry] = useState(null)
  const [convertingEnquiry, setConvertingEnquiry] = useState(null)
  const [losingEnquiry, setLosingEnquiry] = useState(null)

  const debouncedSearch = useDebouncedValue(search, 300)

  const enquiriesQuery = useQuery({
    queryKey: [
      'enquiries',
      {
        search: debouncedSearch,
        status: statusFilter,
        source: sourceFilter,
        vehicle_type: vehicleFilter,
        page,
        page_size: pageSize,
      },
    ],
    queryFn: () =>
      fetchEnquiries({
        search: debouncedSearch,
        status: statusFilter,
        source: sourceFilter,
        vehicle_type: vehicleFilter,
        page,
        page_size: pageSize,
      }),
    placeholderData: (previous) => previous,
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['enquiries'] })
    queryClient.invalidateQueries({ queryKey: ['learners'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const createMutation = useMutation({
    mutationFn: (payload) => createEnquiry(payload),
    onSuccess: () => {
      toast.success('Enquiry created successfully.')
      setFormOpen(false)
      setEditingEnquiry(null)
      setPage(1)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to create enquiry.')),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => updateEnquiry(id, payload),
    onSuccess: (updated) => {
      toast.success('Enquiry updated successfully.')
      setFormOpen(false)
      setEditingEnquiry(null)
      if (viewingEnquiry?.id === updated.id) {
        setViewingEnquiry(updated)
      }
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update enquiry.')),
  })

  const markLostMutation = useMutation({
    mutationFn: (id) => updateEnquiry(id, { status: 'LOST' }),
    onSuccess: (updated) => {
      toast.success(`${updated.full_name} marked as Lost.`)
      setLosingEnquiry(null)
      if (viewingEnquiry?.id === updated.id) {
        setViewingEnquiry(updated)
      }
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to mark enquiry as lost.')),
  })

  const convertMutation = useMutation({
    mutationFn: (id) => convertEnquiry(id),
    onSuccess: (learner) => {
      setConvertingEnquiry(null)
      setViewingEnquiry(null)
      invalidateAll()
      toast.success(`${learner.full_name} converted to an active learner.`, {
        action: {
          label: 'View Profile',
          onClick: () => navigate(`/learners/${learner.id}`),
        },
      })
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'Failed to convert enquiry.'))
      invalidateAll()
    },
  })

  const openCreateModal = () => {
    setEditingEnquiry(null)
    setFormOpen(true)
  }

  const openEditModal = (enquiry) => {
    setEditingEnquiry(enquiry)
    setFormOpen(true)
  }

  const items = enquiriesQuery.data?.items ?? []
  const total = enquiriesQuery.data?.total ?? 0

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Enquiries</h2>
          <p className="text-sm text-slate-500">
            Track phone, WhatsApp, and walk-in leads and convert them into learners.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Add Enquiry
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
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
            aria-label="Search enquiries"
            className="block w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>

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
          <option value="NEW">New</option>
          <option value="CONTACTED">Contacted</option>
          <option value="TRIAL_BOOKED">Trial Booked</option>
          <option value="CONVERTED">Converted</option>
          <option value="LOST">Lost</option>
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => {
            setSourceFilter(e.target.value)
            setPage(1)
          }}
          aria-label="Filter by source"
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Sources</option>
          <option value="PHONE">Phone</option>
          <option value="WHATSAPP">WhatsApp</option>
          <option value="WALK_IN">Walk-in</option>
        </select>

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
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {enquiriesQuery.isLoading ? (
          <div className="flex items-center justify-center py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
            Loading enquiries...
          </div>
        ) : enquiriesQuery.isError ? (
          <div className="px-6 py-12 text-center text-sm text-red-600">
            {extractApiError(enquiriesQuery.error, 'Failed to load enquiries.')}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={MessageSquarePlus}
            title="No enquiries found"
            description={
              search || statusFilter || sourceFilter || vehicleFilter
                ? 'Try clearing your search or filters to see more enquiries.'
                : 'Create your first enquiry to start tracking leads.'
            }
            action={
              !(search || statusFilter || sourceFilter || vehicleFilter) ? (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  Add Enquiry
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
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Vehicle</th>
                    <th className="px-4 py-3">Preferred Time</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {items.map((enquiry) => {
                    const canConvert =
                      enquiry.status !== 'CONVERTED' && enquiry.status !== 'LOST'
                    const canMarkLost =
                      enquiry.status !== 'CONVERTED' && enquiry.status !== 'LOST'

                    return (
                      <tr key={enquiry.id} className="transition hover:bg-slate-50/80">
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-900">{enquiry.full_name}</p>
                          <p className="text-xs text-slate-500">{enquiry.phone}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <SourceBadge source={enquiry.source} />
                        </td>
                        <td className="px-4 py-3.5">
                          <VehicleBadge vehicle={enquiry.interested_vehicle} />
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          {formatTime12Hour(enquiry.preferred_time)}
                        </td>
                        <td className="px-4 py-3.5">
                          <EnquiryStatusBadge status={enquiry.status} />
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTimeIST(enquiry.created_at)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingEnquiry(enquiry)}
                              title="View enquiry"
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(enquiry)}
                              title="Edit enquiry"
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {canConvert && (
                              <button
                                type="button"
                                onClick={() => setConvertingEnquiry(enquiry)}
                                disabled={convertMutation.isPending}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                Convert
                              </button>
                            )}
                            {enquiry.status === 'CONVERTED' && enquiry.learner_id && (
                              <Link
                                to={`/learners/${enquiry.learner_id}`}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 transition hover:bg-blue-100"
                              >
                                Learner
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </Link>
                            )}
                            {canMarkLost && (
                              <button
                                type="button"
                                onClick={() => setLosingEnquiry(enquiry)}
                                title="Mark as Lost"
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-amber-50 hover:text-amber-700"
                              >
                                <Ban className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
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
      <EnquiryFormModal
        open={formOpen}
        enquiry={editingEnquiry}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onClose={() => {
          setFormOpen(false)
          setEditingEnquiry(null)
        }}
        onSubmitCreate={(payload) => createMutation.mutate(payload)}
        onSubmitUpdate={(id, payload) => updateMutation.mutate({ id, payload })}
      />

      {/* View Enquiry Modal */}
      <Modal
        open={Boolean(viewingEnquiry)}
        onClose={() => setViewingEnquiry(null)}
        title={viewingEnquiry?.full_name ?? 'Enquiry Details'}
        description={
          viewingEnquiry ? `Received on ${formatDateTimeIST(viewingEnquiry.created_at)}` : undefined
        }
      >
        {viewingEnquiry && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <EnquiryStatusBadge status={viewingEnquiry.status} />
              <SourceBadge source={viewingEnquiry.source} />
              <VehicleBadge vehicle={viewingEnquiry.interested_vehicle} />
            </div>

            <dl className="grid grid-cols-1 gap-4 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">Phone</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{viewingEnquiry.phone}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Email</dt>
                <dd className="mt-0.5 text-slate-900">{viewingEnquiry.email ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Preferred Time</dt>
                <dd className="mt-0.5 text-slate-900">
                  {formatTime12Hour(viewingEnquiry.preferred_time)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Instructor Preference</dt>
                <dd className="mt-0.5 text-slate-900">
                  {formatLabel(viewingEnquiry.preferred_instructor_gender)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Learner Licence</dt>
                <dd className="mt-0.5 text-slate-900">
                  {viewingEnquiry.has_learner_licence ? 'Yes, available' : 'No'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Trial Requested</dt>
                <dd className="mt-0.5 text-slate-900">
                  {viewingEnquiry.trial_required ? 'Yes' : 'No'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Pickup Address</dt>
                <dd className="mt-0.5 text-slate-900">
                  {viewingEnquiry.pickup_address ?? '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Notes</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-slate-900">
                  {viewingEnquiry.notes ?? '—'}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => {
                  const target = viewingEnquiry
                  setViewingEnquiry(null)
                  openEditModal(target)
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-4 w-4" />
                Edit
              </button>
              {viewingEnquiry.status === 'CONVERTED' && viewingEnquiry.learner_id && (
                <Link
                  to={`/learners/${viewingEnquiry.learner_id}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  View Learner Profile
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              )}
              {viewingEnquiry.status !== 'CONVERTED' && viewingEnquiry.status !== 'LOST' && (
                <button
                  type="button"
                  onClick={() => setConvertingEnquiry(viewingEnquiry)}
                  disabled={convertMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <UserCheck className="h-4 w-4" />
                  Convert to Learner
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Convert Confirmation */}
      <ConfirmDialog
        open={Boolean(convertingEnquiry)}
        title="Convert Enquiry to Learner"
        description={
          convertingEnquiry
            ? `All existing information for ${convertingEnquiry.full_name} (name, phone, email, vehicle preference, learner licence availability, preferred time, pickup address, instructor preference, and notes) will be transferred automatically into a new Active Learner profile, and this enquiry will be marked Converted.`
            : ''
        }
        confirmLabel={convertMutation.isPending ? 'Converting...' : 'Confirm Conversion'}
        isLoading={convertMutation.isPending}
        onConfirm={() => {
          if (convertingEnquiry && !convertMutation.isPending) {
            convertMutation.mutate(convertingEnquiry.id)
          }
        }}
        onCancel={() => setConvertingEnquiry(null)}
      />

      {/* Mark as Lost Confirmation */}
      <ConfirmDialog
        open={Boolean(losingEnquiry)}
        title="Mark Enquiry as Lost"
        description={
          losingEnquiry
            ? `Are you sure you want to mark ${losingEnquiry.full_name}'s enquiry as Lost? The enquiry history is preserved and can be reopened later if the customer returns.`
            : ''
        }
        confirmLabel="Mark as Lost"
        variant="danger"
        isLoading={markLostMutation.isPending}
        onConfirm={() => {
          if (losingEnquiry && !markLostMutation.isPending) {
            markLostMutation.mutate(losingEnquiry.id)
          }
        }}
        onCancel={() => setLosingEnquiry(null)}
      />
    </div>
  )
}

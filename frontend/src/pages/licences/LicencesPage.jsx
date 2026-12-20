import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { FileBadge2, Loader2, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '../../components/EmptyState'
import { Modal } from '../../components/Modal'
import { LicenceStatusBadge, VehicleBadge } from '../../components/StatusBadge'
import { extractApiError } from '../../services/api'
import { fetchEnrollments } from '../../services/enrollments'
import { fetchLearners } from '../../services/learners'
import { createLicenceApplication, listLicenceApplications } from '../../services/licences'
import { formatDateIST } from '../../utils/format'

const STATUSES = [
  'DOCUMENTS_PENDING',
  'DOCUMENTS_VERIFIED',
  'LL_APPLICATION_SUBMITTED',
  'LL_ISSUED',
  'TRAINING_IN_PROGRESS',
  'READY_FOR_TEST',
  'TEST_BOOKED',
  'TEST_FAILED',
  'TEST_PASSED',
  'DL_APPLICATION_SUBMITTED',
  'DL_ISSUED',
  'CLOSED',
]

export function LicencesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [catFilter, setCatFilter] = useState('')
  const [modalOpen, setModalOpen] = useState(Boolean(searchParams.get('new')))

  const [form, setForm] = useState({
    learner_id: searchParams.get('learner_id') || '',
    enrollment_id: searchParams.get('enrollment_id') || '',
    licence_category: 'CAR',
    existing_ll_holder: false,
    external_reference: '',
    notes: '',
  })

  const appsQuery = useQuery({
    queryKey: ['licence-applications', search, statusFilter, catFilter],
    queryFn: () => listLicenceApplications({ search, status: statusFilter, licence_category: catFilter }),
  })

  const learnersQuery = useQuery({
    queryKey: ['learners', { page: 1, page_size: 100 }],
    queryFn: () => fetchLearners({ page: 1, page_size: 100 }),
    enabled: modalOpen,
  })

  const enrollmentsQuery = useQuery({
    queryKey: ['enrollments', { learner_id: form.learner_id, page: 1, page_size: 50 }],
    queryFn: () => fetchEnrollments({ learner_id: form.learner_id, page: 1, page_size: 50 }),
    enabled: Boolean(modalOpen && form.learner_id),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      createLicenceApplication({
        learner_id: form.learner_id,
        enrollment_id: form.enrollment_id || null,
        licence_category: form.licence_category,
        existing_ll_holder: form.existing_ll_holder,
        external_reference: form.external_reference || null,
        notes: form.notes || null,
      }),
    onSuccess: (app) => {
      toast.success(`Licence application created (${app.service_mode}).`)
      setModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['licence-applications'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
      navigate(`/licences/${app.id}`)
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to create licence application.')),
  })

  const apps = appsQuery.data || []

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Licence &amp; RTO Management</h2>
          <p className="text-sm text-slate-500">
            Internal workflow for learner licences, RTO driving test scheduling, results, government fees, and permanent licences. No live Parivahan integration.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> New Application
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs md:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search learner or reference..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="">All Workflow Stages</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}
        </select>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="">All Categories</option>
          <option value="CAR">Car</option>
          <option value="SCOOTER">Scooter</option>
        </select>
      </div>

      {/* List */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {appsQuery.isLoading ? (
          <div className="flex items-center justify-center py-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading applications...
          </div>
        ) : apps.length === 0 ? (
          <EmptyState
            icon={FileBadge2}
            title="No licence applications yet"
            description="Create an application for a learner to track learner licence issuance, RTO test eligibility, bookings, and permanent licence."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Learner</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Service Mode</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">LL Expiry</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {apps.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{a.learner_name || 'Learner'}</p>
                      <p className="text-xs text-slate-500">{a.course_name || 'No linked course'}</p>
                    </td>
                    <td className="px-4 py-3"><VehicleBadge vehicle={a.licence_category} /></td>
                    <td className="px-4 py-3">
                      <span className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                        a.service_mode === 'ASSISTED'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}>
                        {a.service_mode === 'ASSISTED' ? 'Assisted' : 'Tracking Only'}
                      </span>
                    </td>
                    <td className="px-4 py-3"><LicenceStatusBadge status={a.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-600">{a.learner_licence?.expiry_date || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateIST(a.updated_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/licences/${a.id}`}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Licence Application"
        description="Service mode (ASSISTED vs TRACKING_ONLY) is derived automatically from the linked course benefit flags."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            createMutation.mutate()
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Learner *</label>
            <select
              required
              value={form.learner_id}
              onChange={(e) => setForm((p) => ({ ...p, learner_id: e.target.value, enrollment_id: '' }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select learner...</option>
              {(learnersQuery.data?.items || []).map((l) => (
                <option key={l.id} value={l.id}>{l.full_name} ({l.phone})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Linked Enrollment</label>
              <select
                value={form.enrollment_id}
                onChange={(e) => setForm((p) => ({ ...p, enrollment_id: e.target.value }))}
                disabled={!form.learner_id}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
              >
                <option value="">None</option>
                {(enrollmentsQuery.data?.items || []).map((e) => (
                  <option key={e.id} value={e.id}>{e.course_name || e.vehicle_type}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Licence Category *</label>
              <select
                value={form.licence_category}
                onChange={(e) => setForm((p) => ({ ...p, licence_category: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={form.existing_ll_holder}
              onChange={(e) => setForm((p) => ({ ...p, existing_ll_holder: e.target.checked }))}
              className="rounded border-slate-300"
            />
            Learner already holds an existing Learner Licence (LL)
          </label>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">External RTO Application Ref (optional)</label>
            <input
              type="text"
              value={form.external_reference}
              onChange={(e) => setForm((p) => ({ ...p, external_reference: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={createMutation.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
              {createMutation.isPending ? 'Creating...' : 'Create Application'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

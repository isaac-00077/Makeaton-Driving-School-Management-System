import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Car, Loader2, Pencil, Plus, Search, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '../../components/EmptyState'
import { VehicleBadge, VehicleStatusBadge } from '../../components/StatusBadge'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { extractApiError } from '../../services/api'
import { createVehicle, fetchVehicles, updateVehicle } from '../../services/vehicles'
import { formatLabel } from '../../utils/format'
import { VehicleFormModal } from './VehicleFormModal'

export function VehiclesPage() {
  const queryClient = useQueryClient()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingVehicle, setEditingVehicle] = useState(null)

  const debouncedSearch = useDebouncedValue(search, 300)

  const vehiclesQuery = useQuery({
    queryKey: [
      'vehicles',
      {
        search: debouncedSearch,
        status: statusFilter,
        vehicle_type: typeFilter,
      },
    ],
    queryFn: () =>
      fetchVehicles({
        search: debouncedSearch,
        status: statusFilter,
        vehicle_type: typeFilter,
      }),
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['vehicles'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const createMutation = useMutation({
    mutationFn: (payload) => createVehicle(payload),
    onSuccess: (vehicle) => {
      toast.success(`${vehicle.name} (${vehicle.registration_number}) added to fleet.`)
      setFormOpen(false)
      setEditingVehicle(null)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to add vehicle.')),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => updateVehicle(id, payload),
    onSuccess: (vehicle) => {
      toast.success(`${vehicle.name} updated.`)
      setFormOpen(false)
      setEditingVehicle(null)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update vehicle.')),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => updateVehicle(id, { status }),
    onSuccess: (vehicle) => {
      toast.success(`${vehicle.name} marked as ${formatLabel(vehicle.status)}.`)
      invalidateAll()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update vehicle status.')),
  })

  const items = vehiclesQuery.data ?? []

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Vehicles</h2>
          <p className="text-sm text-slate-500">
            Track dual-control cars, scooters, odometer readings, and maintenance status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingVehicle(null)
            setFormOpen(true)
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Add Vehicle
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
            placeholder="Search name, model, or reg. no..."
            aria-label="Search vehicles"
            className="block w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by vehicle type"
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Types</option>
          <option value="CAR">Car</option>
          <option value="SCOOTER">Scooter</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="AVAILABLE">Available</option>
          <option value="MAINTENANCE">Maintenance</option>
          <option value="BREAKDOWN">Breakdown</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {vehiclesQuery.isLoading ? (
          <div className="flex items-center justify-center py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
            Loading vehicles...
          </div>
        ) : vehiclesQuery.isError ? (
          <div className="px-6 py-12 text-center text-sm text-red-600">
            {extractApiError(vehiclesQuery.error, 'Failed to load vehicles.')}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Car}
            title="No vehicles found"
            description={
              search || statusFilter || typeFilter
                ? 'Try clearing your search or filters.'
                : 'Add your first training car or scooter to the fleet.'
            }
            action={
              !(search || statusFilter || typeFilter) ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingVehicle(null)
                    setFormOpen(true)
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  Add Vehicle
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Registration</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Dual Control</th>
                  <th className="px-4 py-3">Odometer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {items.map((vehicle) => (
                  <tr key={vehicle.id} className="transition hover:bg-slate-50/80">
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{vehicle.name}</p>
                      <p className="text-xs text-slate-500">{vehicle.model}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-700">
                      {vehicle.registration_number}
                    </td>
                    <td className="px-4 py-3.5">
                      <VehicleBadge vehicle={vehicle.vehicle_type} />
                    </td>
                    <td className="px-4 py-3.5">
                      {vehicle.is_dual_control ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Yes
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">No</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                      {Number(vehicle.odometer).toLocaleString('en-IN')} km
                    </td>
                    <td className="px-4 py-3.5">
                      <VehicleStatusBadge status={vehicle.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <select
                          value={vehicle.status}
                          disabled={statusMutation.isPending}
                          aria-label={`Change status for ${vehicle.name}`}
                          onChange={(e) =>
                            statusMutation.mutate({
                              id: vehicle.id,
                              status: e.target.value,
                            })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:opacity-60"
                        >
                          <option value="AVAILABLE">Available</option>
                          <option value="MAINTENANCE">Maintenance</option>
                          <option value="BREAKDOWN">Breakdown</option>
                          <option value="INACTIVE">Inactive</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingVehicle(vehicle)
                            setFormOpen(true)
                          }}
                          title="Edit vehicle"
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

      <VehicleFormModal
        open={formOpen}
        vehicle={editingVehicle}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onClose={() => {
          setFormOpen(false)
          setEditingVehicle(null)
        }}
        onSubmitCreate={(payload) => createMutation.mutate(payload)}
        onSubmitUpdate={(id, payload) => updateMutation.mutate({ id, payload })}
      />
    </div>
  )
}

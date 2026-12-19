import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { Modal } from '../../components/Modal'

const REG_REGEX = /^[A-Z0-9]{3,20}$/

const vehicleSchema = z.object({
  registration_number: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase().replace(/[\s-]+/g, ''))
    .refine((v) => REG_REGEX.test(v), 'Enter 3–20 letters/digits (e.g. MH12DE0001)'),
  name: z
    .string()
    .trim()
    .min(1, 'Vehicle name is required')
    .max(100, 'Vehicle name must be at most 100 characters'),
  vehicle_type: z.enum(['CAR', 'SCOOTER']),
  model: z
    .string()
    .trim()
    .min(1, 'Model is required')
    .max(100, 'Model must be at most 100 characters'),
  is_dual_control: z.boolean(),
  status: z.enum(['AVAILABLE', 'MAINTENANCE', 'BREAKDOWN', 'INACTIVE']),
  odometer: z.coerce
    .number({ invalid_type_error: 'Enter a valid odometer reading' })
    .int('Odometer must be a whole number')
    .min(0, 'Odometer cannot be negative'),
})

export function VehicleFormModal({
  open,
  vehicle,
  isSubmitting,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
}) {
  const isEditing = Boolean(vehicle)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(vehicleSchema),
    defaultValues: {
      registration_number: '',
      name: '',
      vehicle_type: 'CAR',
      model: '',
      is_dual_control: true,
      status: 'AVAILABLE',
      odometer: 0,
    },
  })

  useEffect(() => {
    if (!open) return
    if (vehicle) {
      reset({
        registration_number: vehicle.registration_number,
        name: vehicle.name,
        vehicle_type: vehicle.vehicle_type,
        model: vehicle.model,
        is_dual_control: Boolean(vehicle.is_dual_control),
        status: vehicle.status,
        odometer: Number(vehicle.odometer),
      })
    } else {
      reset({
        registration_number: '',
        name: '',
        vehicle_type: 'CAR',
        model: '',
        is_dual_control: true,
        status: 'AVAILABLE',
        odometer: 0,
      })
    }
  }, [open, vehicle, reset])

  const onSubmit = (values) => {
    if (vehicle) {
      onSubmitUpdate(vehicle.id, values)
    } else {
      onSubmitCreate(values)
    }
  }

  return (
    <Modal
      open={open}
      onClose={isSubmitting ? () => {} : onClose}
      title={isEditing ? 'Edit Vehicle' : 'Add Vehicle'}
      description={
        isEditing
          ? 'Update fleet vehicle details, odometer reading, or operational status.'
          : 'Register a new dual-control car or training scooter.'
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="veh-reg" className="block text-sm font-medium text-slate-700">
              Registration Number <span className="text-red-500">*</span>
            </label>
            <input
              id="veh-reg"
              type="text"
              placeholder="e.g. MH12DE0001"
              {...register('registration_number')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.registration_number && (
              <p className="mt-1 text-xs text-red-600">{errors.registration_number.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="veh-name" className="block text-sm font-medium text-slate-700">
              Fleet Name <span className="text-red-500">*</span>
            </label>
            <input
              id="veh-name"
              type="text"
              placeholder="e.g. Swift Dzire #1"
              {...register('name')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.name && (
              <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="veh-type" className="block text-sm font-medium text-slate-700">
              Vehicle Type <span className="text-red-500">*</span>
            </label>
            <select
              id="veh-type"
              {...register('vehicle_type')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="CAR">Car</option>
              <option value="SCOOTER">Scooter</option>
            </select>
          </div>

          <div>
            <label htmlFor="veh-model" className="block text-sm font-medium text-slate-700">
              Model <span className="text-red-500">*</span>
            </label>
            <input
              id="veh-model"
              type="text"
              placeholder="e.g. Maruti Swift 2024"
              {...register('model')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.model && (
              <p className="mt-1 text-xs text-red-600">{errors.model.message}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="veh-odometer" className="block text-sm font-medium text-slate-700">
              Odometer (km) <span className="text-red-500">*</span>
            </label>
            <input
              id="veh-odometer"
              type="number"
              min="0"
              step="1"
              {...register('odometer')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.odometer && (
              <p className="mt-1 text-xs text-red-600">{errors.odometer.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="veh-status" className="block text-sm font-medium text-slate-700">
              Status <span className="text-red-500">*</span>
            </label>
            <select
              id="veh-status"
              {...register('status')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="AVAILABLE">Available</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="BREAKDOWN">Breakdown</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 pt-1 text-sm text-slate-700">
          <input
            type="checkbox"
            {...register('is_dual_control')}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
          />
          Equipped with dual-control pedals
        </label>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEditing ? 'Save Changes' : 'Add Vehicle'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

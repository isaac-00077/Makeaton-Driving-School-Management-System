import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { toBackendTime, toTimeInputValue } from '../../utils/format'

const PHONE_REGEX = /^\+?[0-9]{7,15}$/

const instructorSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(1, 'Full name is required')
      .max(100, 'Full name must be at most 100 characters'),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s\-()]+/g, ''))
      .refine((v) => PHONE_REGEX.test(v), 'Enter a valid 7–15 digit phone number'),
    gender: z.enum(['FEMALE', 'MALE', 'OTHER']),
    vehicle_qualification: z.enum(['CAR', 'SCOOTER', 'BOTH']),
    shift_start: z.string().min(1, 'Shift start time is required'),
    shift_end: z.string().min(1, 'Shift end time is required'),
    hourly_rate: z.coerce
      .number({ invalid_type_error: 'Enter a valid hourly rate' })
      .min(0, 'Hourly rate cannot be negative'),
    status: z.enum(['AVAILABLE', 'ON_LEAVE', 'INACTIVE']),
  })
  .refine((data) => data.shift_start < data.shift_end, {
    message: 'Shift end must be after shift start',
    path: ['shift_end'],
  })

export function InstructorFormModal({
  open,
  instructor,
  isSubmitting,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
}) {
  const isEditing = Boolean(instructor)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(instructorSchema),
    defaultValues: {
      full_name: '',
      phone: '',
      gender: 'MALE',
      vehicle_qualification: 'CAR',
      shift_start: '06:00',
      shift_end: '12:00',
      hourly_rate: 300,
      status: 'AVAILABLE',
    },
  })

  useEffect(() => {
    if (!open) return
    if (instructor) {
      reset({
        full_name: instructor.full_name,
        phone: instructor.phone,
        gender: instructor.gender,
        vehicle_qualification: instructor.vehicle_qualification,
        shift_start: toTimeInputValue(instructor.shift_start),
        shift_end: toTimeInputValue(instructor.shift_end),
        hourly_rate: Number(instructor.hourly_rate),
        status: instructor.status,
      })
    } else {
      reset({
        full_name: '',
        phone: '',
        gender: 'MALE',
        vehicle_qualification: 'CAR',
        shift_start: '06:00',
        shift_end: '12:00',
        hourly_rate: 300,
        status: 'AVAILABLE',
      })
    }
  }, [open, instructor, reset])

  const onSubmit = (values) => {
    const payload = {
      full_name: values.full_name,
      phone: values.phone,
      gender: values.gender,
      vehicle_qualification: values.vehicle_qualification,
      shift_start: toBackendTime(values.shift_start),
      shift_end: toBackendTime(values.shift_end),
      hourly_rate: values.hourly_rate.toFixed(2),
      status: values.status,
    }

    if (instructor) {
      onSubmitUpdate(instructor.id, payload)
    } else {
      onSubmitCreate(payload)
    }
  }

  return (
    <Modal
      open={open}
      onClose={isSubmitting ? () => {} : onClose}
      title={isEditing ? 'Edit Instructor' : 'Add Instructor'}
      description={
        isEditing
          ? 'Update instructor details, shift timing (IST), rate, or availability.'
          : 'Add a new driving instructor to FirstGear.'
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ins-name" className="block text-sm font-medium text-slate-700">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              id="ins-name"
              type="text"
              placeholder="e.g. Suresh Patil"
              {...register('full_name')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.full_name && (
              <p className="mt-1 text-xs text-red-600">{errors.full_name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="ins-phone" className="block text-sm font-medium text-slate-700">
              Phone Number <span className="text-red-500">*</span>
            </label>
            <input
              id="ins-phone"
              type="tel"
              placeholder="e.g. 9876543210"
              {...register('phone')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.phone && (
              <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ins-gender" className="block text-sm font-medium text-slate-700">
              Gender <span className="text-red-500">*</span>
            </label>
            <select
              id="ins-gender"
              {...register('gender')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div>
            <label htmlFor="ins-qual" className="block text-sm font-medium text-slate-700">
              Vehicle Qualification <span className="text-red-500">*</span>
            </label>
            <select
              id="ins-qual"
              {...register('vehicle_qualification')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="CAR">Car</option>
              <option value="SCOOTER">Scooter</option>
              <option value="BOTH">Both (Car &amp; Scooter)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ins-shift-start" className="block text-sm font-medium text-slate-700">
              Shift Start (IST) <span className="text-red-500">*</span>
            </label>
            <input
              id="ins-shift-start"
              type="time"
              {...register('shift_start')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.shift_start && (
              <p className="mt-1 text-xs text-red-600">{errors.shift_start.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="ins-shift-end" className="block text-sm font-medium text-slate-700">
              Shift End (IST) <span className="text-red-500">*</span>
            </label>
            <input
              id="ins-shift-end"
              type="time"
              {...register('shift_end')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.shift_end && (
              <p className="mt-1 text-xs text-red-600">{errors.shift_end.message}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ins-rate" className="block text-sm font-medium text-slate-700">
              Hourly Rate (₹) <span className="text-red-500">*</span>
            </label>
            <input
              id="ins-rate"
              type="number"
              min="0"
              step="0.01"
              placeholder="300.00"
              {...register('hourly_rate')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.hourly_rate && (
              <p className="mt-1 text-xs text-red-600">{errors.hourly_rate.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="ins-status" className="block text-sm font-medium text-slate-700">
              Availability Status <span className="text-red-500">*</span>
            </label>
            <select
              id="ins-status"
              {...register('status')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="AVAILABLE">Available</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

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
            {isEditing ? 'Save Changes' : 'Add Instructor'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

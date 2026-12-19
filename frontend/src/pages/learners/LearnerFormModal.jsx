import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { toBackendTime, toTimeInputValue } from '../../utils/format'

const PHONE_REGEX = /^\+?[0-9]{10,14}$/

const learnerSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name must be at most 100 characters'),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s\-()]+/g, ''))
    .refine((v) => PHONE_REGEX.test(v), 'Enter a valid 10–14 digit phone number'),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || z.string().email().safeParse(v).success, 'Enter a valid email address'),
  date_of_birth: z.string().refine(
    (v) => {
      if (!v) return true
      const today = new Date().toISOString().slice(0, 10)
      return v <= today
    },
    { message: 'Date of birth cannot be in the future' }
  ),
  address: z.string().max(1000),
  preferred_vehicle: z.enum(['CAR', 'SCOOTER']),
  preferred_time: z.string(),
  pickup_address: z.string().max(1000),
  has_learner_licence: z.boolean(),
  preferred_instructor_gender: z.enum(['', 'MALE', 'FEMALE', 'ANY']),
  notes: z.string().max(2000),
})

export function LearnerFormModal({
  open,
  learner,
  isSubmitting,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
}) {
  const isEditing = Boolean(learner)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(learnerSchema),
    defaultValues: {
      full_name: '',
      phone: '',
      email: '',
      date_of_birth: '',
      address: '',
      preferred_vehicle: 'CAR',
      preferred_time: '',
      pickup_address: '',
      has_learner_licence: false,
      preferred_instructor_gender: 'ANY',
      notes: '',
    },
  })

  useEffect(() => {
    if (!open) return
    if (learner) {
      reset({
        full_name: learner.full_name,
        phone: learner.phone,
        email: learner.email ?? '',
        date_of_birth: learner.date_of_birth ?? '',
        address: learner.address ?? '',
        preferred_vehicle: learner.preferred_vehicle,
        preferred_time: toTimeInputValue(learner.preferred_time),
        pickup_address: learner.pickup_address ?? '',
        has_learner_licence: learner.has_learner_licence,
        preferred_instructor_gender: learner.preferred_instructor_gender ?? '',
        notes: learner.notes ?? '',
      })
    } else {
      reset({
        full_name: '',
        phone: '',
        email: '',
        date_of_birth: '',
        address: '',
        preferred_vehicle: 'CAR',
        preferred_time: '',
        pickup_address: '',
        has_learner_licence: false,
        preferred_instructor_gender: 'ANY',
        notes: '',
      })
    }
  }, [open, learner, reset])

  const onSubmit = (values) => {
    const payload = {
      full_name: values.full_name,
      phone: values.phone,
      email: values.email.trim() || null,
      date_of_birth: values.date_of_birth || null,
      address: values.address.trim() || null,
      preferred_vehicle: values.preferred_vehicle,
      preferred_time: toBackendTime(values.preferred_time),
      pickup_address: values.pickup_address.trim() || null,
      has_learner_licence: values.has_learner_licence,
      preferred_instructor_gender: values.preferred_instructor_gender || null,
      notes: values.notes.trim() || null,
    }

    if (learner) {
      onSubmitUpdate(learner.id, payload)
    } else {
      onSubmitCreate(payload)
    }
  }

  return (
    <Modal
      open={open}
      onClose={isSubmitting ? () => {} : onClose}
      title={isEditing ? 'Edit Learner Profile' : 'Register Learner'}
      description={
        isEditing
          ? 'Update personal details, contact information, or driving preferences.'
          : 'Register a walk-in or direct learner without an existing enquiry.'
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lrn-name" className="block text-sm font-medium text-slate-700">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              id="lrn-name"
              type="text"
              placeholder="e.g. Rohan Kulkarni"
              {...register('full_name')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.full_name && (
              <p className="mt-1 text-xs text-red-600">{errors.full_name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="lrn-phone" className="block text-sm font-medium text-slate-700">
              Phone Number <span className="text-red-500">*</span>
            </label>
            <input
              id="lrn-phone"
              type="tel"
              placeholder="e.g. 9988776655"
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
            <label htmlFor="lrn-email" className="block text-sm font-medium text-slate-700">
              Email (Optional)
            </label>
            <input
              id="lrn-email"
              type="email"
              placeholder="name@example.com"
              {...register('email')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="lrn-dob" className="block text-sm font-medium text-slate-700">
              Date of Birth
            </label>
            <input
              id="lrn-dob"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              {...register('date_of_birth')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.date_of_birth && (
              <p className="mt-1 text-xs text-red-600">{errors.date_of_birth.message}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="lrn-vehicle" className="block text-sm font-medium text-slate-700">
              Preferred Vehicle <span className="text-red-500">*</span>
            </label>
            <select
              id="lrn-vehicle"
              {...register('preferred_vehicle')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="CAR">Car</option>
              <option value="SCOOTER">Scooter</option>
            </select>
          </div>

          <div>
            <label htmlFor="lrn-time" className="block text-sm font-medium text-slate-700">
              Preferred Time
            </label>
            <input
              id="lrn-time"
              type="time"
              {...register('preferred_time')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="lrn-gender" className="block text-sm font-medium text-slate-700">
              Instructor Pref.
            </label>
            <select
              id="lrn-gender"
              {...register('preferred_instructor_gender')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="ANY">Any</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="">Not specified</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lrn-address" className="block text-sm font-medium text-slate-700">
              Residential Address
            </label>
            <input
              id="lrn-address"
              type="text"
              placeholder="e.g. Baner, Pune"
              {...register('address')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="lrn-pickup" className="block text-sm font-medium text-slate-700">
              Pickup Address
            </label>
            <input
              id="lrn-pickup"
              type="text"
              placeholder="e.g. Baner Road, Pune"
              {...register('pickup_address')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 pt-1 text-sm text-slate-700">
          <input
            type="checkbox"
            {...register('has_learner_licence')}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
          />
          Holds a valid learner licence
        </label>

        <div>
          <label htmlFor="lrn-notes" className="block text-sm font-medium text-slate-700">
            Notes
          </label>
          <textarea
            id="lrn-notes"
            rows={3}
            placeholder="Training notes, availability, or preferences..."
            {...register('notes')}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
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
            {isEditing ? 'Save Changes' : 'Register Learner'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { toBackendTime, toTimeInputValue } from '../../utils/format'

const PHONE_REGEX = /^\+?[0-9]{10,14}$/

const enquirySchema = z.object({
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
  source: z.enum(['PHONE', 'WHATSAPP', 'WALK_IN']),
  interested_vehicle: z.enum(['CAR', 'SCOOTER']),
  has_learner_licence: z.boolean(),
  preferred_time: z.string(),
  pickup_address: z.string().max(1000),
  trial_required: z.boolean(),
  preferred_instructor_gender: z.enum(['', 'MALE', 'FEMALE', 'ANY']),
  notes: z.string().max(2000),
  status: z.enum(['NEW', 'CONTACTED', 'TRIAL_BOOKED', 'CONVERTED', 'LOST']).optional(),
})

const EDITABLE_STATUS_OPTIONS = [
  { value: 'NEW', label: 'New' },
  { value: 'CONTACTED', label: 'Contacted' },
  { value: 'TRIAL_BOOKED', label: 'Trial Booked' },
  { value: 'LOST', label: 'Lost' },
]

export function EnquiryFormModal({
  open,
  enquiry,
  isSubmitting,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
}) {
  const isEditing = Boolean(enquiry)
  const isConverted = enquiry?.status === 'CONVERTED'

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(enquirySchema),
    defaultValues: {
      full_name: '',
      phone: '',
      email: '',
      source: 'PHONE',
      interested_vehicle: 'CAR',
      has_learner_licence: false,
      preferred_time: '',
      pickup_address: '',
      trial_required: false,
      preferred_instructor_gender: 'ANY',
      notes: '',
      status: 'NEW',
    },
  })

  useEffect(() => {
    if (!open) return
    if (enquiry) {
      reset({
        full_name: enquiry.full_name,
        phone: enquiry.phone,
        email: enquiry.email ?? '',
        source: enquiry.source,
        interested_vehicle: enquiry.interested_vehicle,
        has_learner_licence: enquiry.has_learner_licence,
        preferred_time: toTimeInputValue(enquiry.preferred_time),
        pickup_address: enquiry.pickup_address ?? '',
        trial_required: enquiry.trial_required,
        preferred_instructor_gender: enquiry.preferred_instructor_gender ?? '',
        notes: enquiry.notes ?? '',
        status: enquiry.status,
      })
    } else {
      reset({
        full_name: '',
        phone: '',
        email: '',
        source: 'PHONE',
        interested_vehicle: 'CAR',
        has_learner_licence: false,
        preferred_time: '',
        pickup_address: '',
        trial_required: false,
        preferred_instructor_gender: 'ANY',
        notes: '',
        status: 'NEW',
      })
    }
  }, [open, enquiry, reset])

  const onSubmit = (values) => {
    const basePayload = {
      full_name: values.full_name,
      phone: values.phone,
      email: values.email.trim() || null,
      source: values.source,
      interested_vehicle: values.interested_vehicle,
      has_learner_licence: values.has_learner_licence,
      preferred_time: toBackendTime(values.preferred_time),
      pickup_address: values.pickup_address.trim() || null,
      trial_required: values.trial_required,
      preferred_instructor_gender: values.preferred_instructor_gender || null,
      notes: values.notes.trim() || null,
    }

    if (enquiry) {
      const updatePayload = { ...basePayload }
      if (!isConverted && values.status && values.status !== 'CONVERTED') {
        updatePayload.status = values.status
      }
      onSubmitUpdate(enquiry.id, updatePayload)
    } else {
      onSubmitCreate(basePayload)
    }
  }

  return (
    <Modal
      open={open}
      onClose={isSubmitting ? () => {} : onClose}
      title={isEditing ? 'Edit Enquiry' : 'New Enquiry'}
      description={
        isEditing
          ? 'Update customer contact details, preferences, or follow-up status.'
          : 'Capture a new driving school enquiry. Status automatically starts as New.'
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="enq-name" className="block text-sm font-medium text-slate-700">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              id="enq-name"
              type="text"
              placeholder="e.g. Aarav Deshmukh"
              {...register('full_name')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.full_name && (
              <p className="mt-1 text-xs text-red-600">{errors.full_name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="enq-phone" className="block text-sm font-medium text-slate-700">
              Phone Number <span className="text-red-500">*</span>
            </label>
            <input
              id="enq-phone"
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
            <label htmlFor="enq-email" className="block text-sm font-medium text-slate-700">
              Email (Optional)
            </label>
            <input
              id="enq-email"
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
            <label htmlFor="enq-source" className="block text-sm font-medium text-slate-700">
              Enquiry Source <span className="text-red-500">*</span>
            </label>
            <select
              id="enq-source"
              {...register('source')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="PHONE">Phone</option>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="WALK_IN">Walk-in</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="enq-vehicle" className="block text-sm font-medium text-slate-700">
              Vehicle Type <span className="text-red-500">*</span>
            </label>
            <select
              id="enq-vehicle"
              {...register('interested_vehicle')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="CAR">Car</option>
              <option value="SCOOTER">Scooter</option>
            </select>
          </div>

          <div>
            <label htmlFor="enq-time" className="block text-sm font-medium text-slate-700">
              Preferred Time
            </label>
            <input
              id="enq-time"
              type="time"
              {...register('preferred_time')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="enq-gender" className="block text-sm font-medium text-slate-700">
              Instructor Pref.
            </label>
            <select
              id="enq-gender"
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

        {isEditing && (
          <div>
            <label htmlFor="enq-status" className="block text-sm font-medium text-slate-700">
              Status
            </label>
            {isConverted ? (
              <p className="mt-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                Converted (locked to preserve conversion history)
              </p>
            ) : (
              <select
                id="enq-status"
                {...register('status')}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              >
                {EDITABLE_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <div>
          <label htmlFor="enq-pickup" className="block text-sm font-medium text-slate-700">
            Pickup Address (Pune)
          </label>
          <input
            id="enq-pickup"
            type="text"
            placeholder="e.g. Kothrud Depot, Pune"
            {...register('pickup_address')}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              {...register('has_learner_licence')}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            Already has learner licence
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              {...register('trial_required')}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            Trial lesson requested
          </label>
        </div>

        <div>
          <label htmlFor="enq-notes" className="block text-sm font-medium text-slate-700">
            Notes
          </label>
          <textarea
            id="enq-notes"
            rows={3}
            placeholder="Batch timing requests, follow-up details, or special notes..."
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
            {isEditing ? 'Save Changes' : 'Create Enquiry'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

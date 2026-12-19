import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { Modal } from '../../components/Modal'

const courseSchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase().replace(/[\s-]+/g, '_'))
      .refine((v) => /^[A-Z0-9_]{2,50}$/.test(v), 'Code must be 2–50 uppercase letters, digits, or _'),
    name: z.string().trim().min(2, 'Course name is required').max(150),
    description: z.string().max(2000),
    vehicle_type: z.enum(['CAR', 'SCOOTER']),
    pricing_type: z.enum(['PACKAGE', 'PER_LESSON']),
    price: z.coerce.number().min(0, 'Price cannot be negative'),
    total_lessons: z.string(),
    duration_minutes: z.coerce.number().int().min(1, 'Duration must be positive'),
    simulator_sessions: z.coerce.number().int().min(0, 'Cannot be negative'),
    extra_lesson_price: z.string(),
    includes_pickup: z.boolean(),
    includes_theory: z.boolean(),
    includes_licence_service: z.boolean(),
    includes_rto_booking: z.boolean(),
    includes_test_vehicle: z.boolean(),
    requires_driving_licence: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.pricing_type === 'PACKAGE') {
      const n = Number(data.total_lessons)
      if (!data.total_lessons.trim() || !Number.isInteger(n) || n <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['total_lessons'],
          message: 'PACKAGE courses require a positive whole number of lessons',
        })
      }
    } else if (data.total_lessons.trim()) {
      const n = Number(data.total_lessons)
      if (!Number.isInteger(n) || n <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['total_lessons'],
          message: 'Must be a positive whole number if provided',
        })
      }
    }
    if (data.extra_lesson_price.trim()) {
      const ex = Number(data.extra_lesson_price)
      if (Number.isNaN(ex) || ex < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['extra_lesson_price'],
          message: 'Extra lesson price cannot be negative',
        })
      }
    }
  })

export function CourseFormModal({
  open,
  course,
  isSubmitting,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
}) {
  const isEditing = Boolean(course)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(courseSchema),
    defaultValues: {
      code: '',
      name: '',
      description: '',
      vehicle_type: 'CAR',
      pricing_type: 'PACKAGE',
      price: 5000,
      total_lessons: '15',
      duration_minutes: 45,
      simulator_sessions: 0,
      extra_lesson_price: '450',
      includes_pickup: false,
      includes_theory: true,
      includes_licence_service: false,
      includes_rto_booking: false,
      includes_test_vehicle: false,
      requires_driving_licence: false,
    },
  })

  const pricingType = watch('pricing_type')

  useEffect(() => {
    if (!open) return
    if (course) {
      reset({
        code: course.code,
        name: course.name,
        description: course.description ?? '',
        vehicle_type: course.vehicle_type,
        pricing_type: course.pricing_type,
        price: Number(course.price),
        total_lessons: course.total_lessons != null ? String(course.total_lessons) : '',
        duration_minutes: Number(course.duration_minutes),
        simulator_sessions: Number(course.simulator_sessions),
        extra_lesson_price: course.extra_lesson_price != null ? String(Number(course.extra_lesson_price)) : '',
        includes_pickup: course.includes_pickup,
        includes_theory: course.includes_theory,
        includes_licence_service: course.includes_licence_service,
        includes_rto_booking: course.includes_rto_booking,
        includes_test_vehicle: course.includes_test_vehicle,
        requires_driving_licence: course.requires_driving_licence,
      })
    } else {
      reset({
        code: '',
        name: '',
        description: '',
        vehicle_type: 'CAR',
        pricing_type: 'PACKAGE',
        price: 5000,
        total_lessons: '15',
        duration_minutes: 45,
        simulator_sessions: 0,
        extra_lesson_price: '450',
        includes_pickup: false,
        includes_theory: true,
        includes_licence_service: false,
        includes_rto_booking: false,
        includes_test_vehicle: false,
        requires_driving_licence: false,
      })
    }
  }, [open, course, reset])

  const onSubmit = (values) => {
    const payload = {
      name: values.name,
      description: values.description.trim() || null,
      vehicle_type: values.vehicle_type,
      pricing_type: values.pricing_type,
      price: values.price.toFixed(2),
      total_lessons: values.total_lessons.trim() ? Number(values.total_lessons) : null,
      duration_minutes: values.duration_minutes,
      simulator_sessions: values.simulator_sessions,
      extra_lesson_price: values.extra_lesson_price.trim()
        ? Number(values.extra_lesson_price).toFixed(2)
        : null,
      includes_pickup: values.includes_pickup,
      includes_theory: values.includes_theory,
      includes_licence_service: values.includes_licence_service,
      includes_rto_booking: values.includes_rto_booking,
      includes_test_vehicle: values.includes_test_vehicle,
      requires_driving_licence: values.requires_driving_licence,
    }
    if (course) {
      onSubmitUpdate(course.id, payload)
    } else {
      onSubmitCreate({ code: values.code, ...payload })
    }
  }

  return (
    <Modal
      open={open}
      onClose={isSubmitting ? () => {} : onClose}
      title={isEditing ? 'Edit Course' : 'Add Course'}
      description={
        isEditing
          ? 'Updates apply to future enrollments only. Existing enrollment snapshots remain unchanged.'
          : 'Define a new package or pay-per-lesson driving course.'
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="crs-code" className="block text-sm font-medium text-slate-700">
              Course Code <span className="text-red-500">*</span>
            </label>
            <input
              id="crs-code"
              type="text"
              disabled={isEditing}
              placeholder="e.g. CAR_WEEKEND"
              {...register('code')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
            />
            {errors.code && <p className="mt-1 text-xs text-red-600">{errors.code.message}</p>}
          </div>

          <div>
            <label htmlFor="crs-name" className="block text-sm font-medium text-slate-700">
              Course Name <span className="text-red-500">*</span>
            </label>
            <input
              id="crs-name"
              type="text"
              placeholder="e.g. Weekend Car Batch"
              {...register('name')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="crs-vehicle" className="block text-sm font-medium text-slate-700">
              Vehicle Type <span className="text-red-500">*</span>
            </label>
            <select
              id="crs-vehicle"
              {...register('vehicle_type')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="CAR">Car</option>
              <option value="SCOOTER">Scooter</option>
            </select>
          </div>

          <div>
            <label htmlFor="crs-pricing" className="block text-sm font-medium text-slate-700">
              Pricing Type <span className="text-red-500">*</span>
            </label>
            <select
              id="crs-pricing"
              {...register('pricing_type')}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              <option value="PACKAGE">Package</option>
              <option value="PER_LESSON">Per Lesson</option>
            </select>
          </div>

          <div>
            <label htmlFor="crs-price" className="block text-sm font-medium text-slate-700">
              {pricingType === 'PACKAGE' ? 'Package Fee (₹)' : 'Price / Lesson (₹)'}{' '}
              <span className="text-red-500">*</span>
            </label>
            <input
              id="crs-price"
              type="number"
              min="0"
              step="0.01"
              {...register('price')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.price && <p className="mt-1 text-xs text-red-600">{errors.price.message}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div>
            <label htmlFor="crs-lessons" className="block text-sm font-medium text-slate-700">
              Lessons {pricingType === 'PACKAGE' && <span className="text-red-500">*</span>}
            </label>
            <input
              id="crs-lessons"
              type="number"
              min="1"
              step="1"
              placeholder={pricingType === 'PER_LESSON' ? 'Optional' : '20'}
              {...register('total_lessons')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.total_lessons && (
              <p className="mt-1 text-xs text-red-600">{errors.total_lessons.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="crs-duration" className="block text-sm font-medium text-slate-700">
              Duration (min) <span className="text-red-500">*</span>
            </label>
            <input
              id="crs-duration"
              type="number"
              min="1"
              step="1"
              {...register('duration_minutes')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.duration_minutes && (
              <p className="mt-1 text-xs text-red-600">{errors.duration_minutes.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="crs-sim" className="block text-sm font-medium text-slate-700">
              Simulator Sess.
            </label>
            <input
              id="crs-sim"
              type="number"
              min="0"
              step="1"
              {...register('simulator_sessions')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.simulator_sessions && (
              <p className="mt-1 text-xs text-red-600">{errors.simulator_sessions.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="crs-extra" className="block text-sm font-medium text-slate-700">
              Extra Lesson (₹)
            </label>
            <input
              id="crs-extra"
              type="number"
              min="0"
              step="0.01"
              placeholder="e.g. 450"
              {...register('extra_lesson_price')}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
            {errors.extra_lesson_price && (
              <p className="mt-1 text-xs text-red-600">{errors.extra_lesson_price.message}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="crs-desc" className="block text-sm font-medium text-slate-700">
            Description
          </label>
          <textarea
            id="crs-desc"
            rows={2}
            placeholder="Brief summary of what this course includes..."
            {...register('description')}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
          <p className="mb-2.5 text-xs font-semibold tracking-wide text-slate-600 uppercase">
            Included Benefits &amp; Requirements
          </p>
          <div className="grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
            <label className="inline-flex items-center gap-2 text-slate-700">
              <input type="checkbox" {...register('includes_pickup')} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
              Home pickup
            </label>
            <label className="inline-flex items-center gap-2 text-slate-700">
              <input type="checkbox" {...register('includes_theory')} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
              Theory / road signs class
            </label>
            <label className="inline-flex items-center gap-2 text-slate-700">
              <input type="checkbox" {...register('includes_licence_service')} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
              Licence application assistance
            </label>
            <label className="inline-flex items-center gap-2 text-slate-700">
              <input type="checkbox" {...register('includes_rto_booking')} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
              RTO test booking assistance
            </label>
            <label className="inline-flex items-center gap-2 text-slate-700">
              <input type="checkbox" {...register('includes_test_vehicle')} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
              School car for driving test
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-amber-800">
              <input type="checkbox" {...register('requires_driving_licence')} className="h-4 w-4 rounded border-slate-300 text-amber-600" />
              Requires existing driving licence
            </label>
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
            {isEditing ? 'Save Changes' : 'Create Course'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

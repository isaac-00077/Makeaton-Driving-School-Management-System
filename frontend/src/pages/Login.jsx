import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Car, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext'
import { extractApiError } from '../services/api'

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
})

function roleHome(role) {
  if (role === 'LEARNER') return '/portal/learner'
  if (role === 'INSTRUCTOR') return '/portal/instructor'
  if (role === 'PARENT') return '/portal/parent'
  return '/'
}

export function LoginPage() {
  const { isAuthenticated, user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState(null)

  const fromPath = location.state?.from?.pathname || '/'

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  if (isAuthenticated && user) {
    return <Navigate to={roleHome(user.role)} replace />
  }

  const onSubmit = async (values) => {
    setServerError(null)
    try {
      const signedInUser = await login(values.email, values.password)
      toast.success('Signed in to FirstGear.')
      const target = signedInUser?.role === 'ADMIN' ? fromPath : roleHome(signedInUser?.role)
      navigate(target, { replace: true })
    } catch (error) {
      const message = extractApiError(error, 'Invalid email or password.')
      setServerError(message)
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left branding panel */}
      <div className="hidden w-[44%] flex-col justify-between bg-[#0b1628] p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600">
            <Car className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-lg font-semibold tracking-tight">FirstGear</p>
            <p className="text-xs text-slate-400">Driving School Management</p>
          </div>
        </div>

        <div className="max-w-md space-y-5">
          <h1 className="text-3xl leading-tight font-semibold tracking-tight">
            Centralized operations for Pune&apos;s driving school.
          </h1>
          <p className="text-sm leading-6 text-slate-300">
            Capture customer enquiries from phone, WhatsApp, and walk-ins, convert them atomically
            into registered learners, and keep every record organized in one workspace.
          </p>
          <div className="flex items-center gap-2.5 pt-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-blue-400" />
            <span>Administrator access only · JWT-protected API</span>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          FirstGear Management Platform · Phase 1
        </p>
      </div>

      {/* Right login form */}
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Car className="h-5 w-5" />
            </div>
            <div>
              <p className="text-lg font-semibold text-slate-900">FirstGear</p>
              <p className="text-xs text-slate-500">Driving School Management</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">Administrator Sign In</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Sign in with your administrator account to access the dashboard.
            </p>

            {serverError && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-5" noValidate>
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@firstgear.in"
                  {...register('email')}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                />
                {errors.email && (
                  <p className="mt-1.5 text-xs font-medium text-red-600">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    {...register('password')}
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1.5 text-xs font-medium text-red-600">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:ring-2 focus:ring-blue-600/30 focus:outline-none disabled:opacity-70"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {isSubmitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-slate-500">
              Accounts are provisioned by the system administrator. Public registration is disabled.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

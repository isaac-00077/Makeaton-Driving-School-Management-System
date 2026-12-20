import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  Car,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Gauge,
  Loader2,
  ShieldCheck,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { WebGLBoundary, isWebGLAvailable } from '../components/three/WebGLBoundary'
import { useAuth } from '../context/AuthContext'
import { extractApiError } from '../services/api'

const InteractiveHighwayScene = lazy(() => import('../components/three/InteractiveHighwayScene'))

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
})

function roleHome(role) {
  if (role === 'LEARNER') return '/portal/learner'
  if (role === 'INSTRUCTOR') return '/portal/instructor'
  if (role === 'PARENT') return '/portal/parent'
  return '/admin'
}

export function LoginPage() {
  const { isAuthenticated, user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState(null)
  const [hud, setHud] = useState({ speed: 62, gear: '3', score: 0, streak: 0 })
  const controlsRef = useRef(null)

  const fromPath = location.state?.from?.pathname
  const webglOk = useMemo(() => (typeof window !== 'undefined' ? isWebGLAvailable() : false), [])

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
      toast.success(`Welcome back, ${signedInUser?.full_name || 'FirstGear user'}!`)
      const target =
        signedInUser?.role === 'ADMIN' && fromPath && fromPath !== '/' && fromPath !== '/login'
          ? fromPath
          : roleHome(signedInUser?.role)
      navigate(target, { replace: true })
    } catch (error) {
      setServerError(extractApiError(error, 'Invalid email or password.'))
    }
  }

  return (
    <div className="relative flex min-h-screen w-full overflow-hidden bg-[#0A0E17] text-white">
      {/* 100% FULL-BLEED INTERACTIVE 3D HIGHWAY BACKGROUND */}
      <div className="absolute inset-0 z-0">
        {webglOk ? (
          <WebGLBoundary fallback={<div className="fg-road-fallback h-full w-full" />}>
            <Suspense fallback={<div className="fg-road-fallback h-full w-full" />}>
              <InteractiveHighwayScene controlsRef={controlsRef} onTelemetry={setHud} />
            </Suspense>
          </WebGLBoundary>
        ) : (
          <div className="fg-road-fallback h-full w-full" />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0A0E17]/30 via-transparent to-[#0A0E17]/75" />
      </div>

      {/* Top Navigation Overlay */}
      <header className="absolute top-0 right-0 left-0 z-20 flex items-center justify-between px-5 py-5 sm:px-8">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F59E0B] text-[#0A0E17] shadow-lg shadow-amber-500/25">
            <Car className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-lg leading-none font-bold tracking-tight text-white">FirstGear</p>
            <p className="font-mono text-[10px] tracking-widest text-[#F59E0B] uppercase">Pune Driving Telemetry</p>
          </div>
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#0A0E17]/60 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-[#0A0E17]/85"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to City
        </Link>
      </header>

      {/* Main Overlay Content: Playable HUD on left, Floating Glass Sign-In on right */}
      <div className="relative z-10 flex w-full flex-col justify-end gap-6 px-5 pt-24 pb-7 lg:flex-row lg:items-center lg:justify-between lg:px-12 lg:py-16">
        {/* Bottom-Left Interactive Driving Mini-Game Telemetry HUD */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="hidden max-w-sm space-y-3 lg:block lg:self-end"
        >
          <div className="rounded-2xl border border-white/15 bg-[#0A0E17]/70 p-4 backdrop-blur-xl">
            <div className="mb-3 flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-widest text-[#F59E0B] uppercase">
                <Gauge className="h-3.5 w-3.5" /> Live Practice Drive
              </span>
              <span className="font-mono text-[11px] font-semibold text-emerald-400">
                PTS {hud.score} · {hud.streak}x
              </span>
            </div>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="font-mono text-4xl leading-none font-bold text-white">{hud.speed}</p>
                <p className="mt-1 font-mono text-[10px] text-slate-400">KM / H</p>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F59E0B]/50 bg-[#F59E0B]/15 font-mono text-xl font-bold text-[#F59E0B]">
                G{hud.gear}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => controlsRef.current?.left()}
                  aria-label="Steer left"
                  className="rounded-lg border border-white/20 bg-white/10 p-2 text-white hover:bg-white/20"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => controlsRef.current?.right()}
                  aria-label="Steer right"
                  className="rounded-lg border border-white/20 bg-white/10 p-2 text-white hover:bg-white/20"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => controlsRef.current?.flash()}
                  aria-label="Flash headlights"
                  title="Flash headlights (Space)"
                  className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/20 p-2 text-[#F59E0B] hover:bg-[#F59E0B]/30"
                >
                  <Zap className="h-4 w-4" />
                </button>
              </div>
            </div>
            <p className="mt-3 font-mono text-[10px] text-slate-400">
              Use <span className="text-white">←/→</span> or <span className="text-white">A/D</span> to dodge cones &amp; hit green rings · <span className="text-white">W/S</span> speed · <span className="text-white">Space</span> lights
            </p>
          </div>
        </motion.div>

        {/* Floating Frosted Sign In Card */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="mx-auto w-full max-w-md lg:mx-0"
        >
          <div className="rounded-3xl border border-white/20 bg-[#0C1220]/78 p-7 shadow-2xl backdrop-blur-2xl sm:p-9">
            <div className="mb-1 inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-widest text-[#F59E0B] uppercase">
              <ShieldCheck className="h-3.5 w-3.5" /> Unified Role Access
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white">Sign in</h1>
            <p className="mt-1 text-sm text-slate-300">Admin, Learner, Instructor &amp; Parent portals.</p>

            {serverError && (
              <div role="alert" className="mt-4 flex items-center gap-2 rounded-xl border border-red-400/40 bg-red-500/20 px-3.5 py-2.5 text-sm text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="email" className="block text-xs font-semibold tracking-wider text-slate-300 uppercase">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@firstgear.in"
                  {...register('email')}
                  className="mt-1.5 block w-full rounded-xl border border-white/20 bg-[#070B12]/75 px-4 py-3 text-sm text-white placeholder-slate-500 transition focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/30 focus:outline-none"
                />
                {errors.email && <p className="mt-1 text-xs text-red-300">{errors.email.message}</p>}
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-semibold tracking-wider text-slate-300 uppercase">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter password"
                    {...register('password')}
                    className="block w-full rounded-xl border border-white/20 bg-[#070B12]/75 py-3 pr-11 pl-4 text-sm text-white placeholder-slate-500 transition focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/30 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && <p className="mt-1 text-xs text-red-300">{errors.password.message}</p>}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-3.5 text-sm font-bold text-[#0A0E17] shadow-lg shadow-amber-500/25 transition hover:bg-amber-400 disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {isSubmitting ? 'Entering Cockpit...' : 'Enter FirstGear →'}
              </button>
            </form>

            <p className="mt-5 text-center font-mono text-[10px] text-slate-400">
              JWT-protected · Server-enforced RBAC · Test-mode safe
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  )
}

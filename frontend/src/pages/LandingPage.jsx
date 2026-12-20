import { lazy, Suspense, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Navigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Bike,
  Car,
  CheckCircle2,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Wrench,
} from 'lucide-react'
import { WebGLBoundary, isWebGLAvailable } from '../components/three/WebGLBoundary'
import { useAuth } from '../context/AuthContext'
import { getPublicCourses } from '../services/final'

const FirstGearCityScene = lazy(() => import('../components/three/FirstGearCityScene'))

const HOTSPOT_INFO = {
  school: { title: 'FirstGear Driving School', body: 'Structured car, scooter, licence-assisted & refresher courses built for Pune roads.', badge: 'School HQ' },
  car: { title: 'Dual-Control Cars', body: '12 dual-control training cars · 45 min lessons · home pickup · 4 simulator sessions.', badge: 'Car Track' },
  scooter: { title: 'Two-Wheeler Scooters', body: '6 dedicated scooters · balance, traffic control & road sign theory included.', badge: 'Scooter Lane' },
  practice: { title: 'Cone Drills & Theory', body: '28 tracked driving skills & mobile-friendly practice mock tests before your RTO exam.', badge: 'Practice Zone' },
  garage: { title: 'Fleet Safety Garage', body: 'Preventive maintenance, PUC/Insurance tracking & instant replacement suggestions.', badge: 'Safety Garage' },
}

function roleHome(role) {
  if (role === 'LEARNER') return '/portal/learner'
  if (role === 'INSTRUCTOR') return '/portal/instructor'
  if (role === 'PARENT') return '/portal/parent'
  return '/admin'
}

export function LandingPage() {
  const { isAuthenticated, user } = useAuth()
  const [isNight, setIsNight] = useState(false)
  const [quality, setQuality] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? 'low' : 'balanced'))
  const [skipIntro, setSkipIntro] = useState(false)
  const [hotspot, setHotspot] = useState('school')

  const webglOk = useMemo(() => (typeof window !== 'undefined' ? isWebGLAvailable() : false), [])
  const coursesQuery = useQuery({ queryKey: ['public-courses'], queryFn: getPublicCourses, staleTime: 60_000 })

  if (isAuthenticated && user) {
    return <Navigate to={roleHome(user.role)} replace />
  }

  const activeInfo = HOTSPOT_INFO[hotspot] || HOTSPOT_INFO.school
  const courses = coursesQuery.data || []

  return (
    <div className="min-h-screen bg-[#0A0E17] text-[#F8FAFC]">
      {/* 100% FULL-BLEED INTERACTIVE 3D CITY HERO */}
      <section className="relative flex min-h-[94vh] flex-col justify-between overflow-hidden">
        {/* Live Full-Screen 3D Canvas */}
        <div className="absolute inset-0 z-0">
          {webglOk && quality !== 'fallback' ? (
            <WebGLBoundary fallback={<div className="fg-road-fallback h-full w-full" />}>
              <Suspense fallback={<div className="fg-road-fallback h-full w-full" />}>
                <FirstGearCityScene
                  isNight={isNight}
                  quality={quality}
                  skipIntro={skipIntro}
                  onSelectHotspot={setHotspot}
                />
              </Suspense>
            </WebGLBoundary>
          ) : (
            <div className="fg-road-fallback h-full w-full" />
          )}
          {/* Subtle directional vignette ONLY behind left headline text so 3D city fills entire screen */}
          <div className={`pointer-events-none absolute inset-0 ${
            isNight
              ? 'bg-gradient-to-r from-[#0A0E17]/82 via-[#0A0E17]/25 to-transparent'
              : 'bg-gradient-to-r from-[#0A0E17]/75 via-[#0A0E17]/20 to-transparent'
          }`} />
        </div>

        {/* Floating Top Navbar */}
        <header className="relative z-20 mx-auto flex h-20 w-full max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F59E0B] text-[#0A0E17] shadow-lg shadow-amber-500/25">
              <Car className="h-5 w-5" />
            </span>
            <div>
              <p className="font-display text-lg leading-none font-bold tracking-tight text-white">FirstGear</p>
              <p className="font-mono text-[10px] tracking-widest text-[#F59E0B] uppercase">Pune Driving School</p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 rounded-full border border-white/15 bg-[#0A0E17]/55 px-2 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md md:flex">
            <a href="#journey" className="rounded-full px-3.5 py-1.5 transition hover:bg-white/10 hover:text-white">How It Works</a>
            <a href="#courses" className="rounded-full px-3.5 py-1.5 transition hover:bg-white/10 hover:text-white">Courses</a>
            <a href="#safety" className="rounded-full px-3.5 py-1.5 transition hover:bg-white/10 hover:text-white">Safety &amp; Fleet</a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsNight((n) => !n)}
              aria-label={isNight ? 'Switch to daylight' : 'Switch to twilight'}
              className="rounded-full border border-white/20 bg-[#0A0E17]/60 p-2.5 text-white backdrop-blur-md hover:bg-[#0A0E17]/85"
            >
              {isNight ? <Sun className="h-4 w-4 text-[#F59E0B]" /> : <Moon className="h-4 w-4 text-sky-300" />}
            </button>
            <select
              aria-label="3D quality"
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              className="hidden rounded-full border border-white/20 bg-[#0A0E17]/60 px-3 py-2 text-[11px] font-medium text-white backdrop-blur-md sm:block"
            >
              <option value="high">High 3D</option>
              <option value="balanced">Balanced</option>
              <option value="low">Low 3D</option>
              <option value="fallback">Static</option>
            </select>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B] px-5 py-2.5 text-xs font-bold text-[#0A0E17] shadow-lg shadow-amber-500/25 transition hover:bg-amber-400"
            >
              Sign In <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </header>

        {/* Floating Hero Copy */}
        <div className="relative z-10 mx-auto w-full max-w-7xl px-5 py-8 sm:px-8">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }} className="max-w-xl space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-[#0A0E17]/65 px-3.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-[#F59E0B] uppercase backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5" /> Interactive 3D Driving City
            </span>
            <h1 className="font-display text-4xl leading-[1.03] font-bold tracking-tight text-white drop-shadow-lg sm:text-6xl">
              YOUR JOURNEY.
              <br />
              YOUR ROAD.
              <br />
              <span className="text-[#F59E0B]">YOUR FIRSTGEAR.</span>
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-slate-200 sm:text-base">
              Click any building, car, scooter, or cone zone in the live 3D city — then sign in to steer your real driving school operations.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-full bg-[#F59E0B] px-6 py-3 text-sm font-bold text-[#0A0E17] shadow-xl shadow-amber-500/25 transition hover:bg-amber-400"
              >
                Play &amp; Sign In <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#courses"
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#0A0E17]/55 px-5 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-[#0A0E17]/80"
              >
                View Live Courses
              </a>
              <button
                type="button"
                onClick={() => setSkipIntro(true)}
                className="rounded-full px-3 py-2 font-mono text-[11px] text-slate-200 underline-offset-4 hover:underline"
              >
                Skip Intro
              </button>
            </div>
          </motion.div>
        </div>

        {/* Bottom Floating Hotspot Selector + Info Strip */}
        <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col items-start justify-between gap-4 px-5 pb-7 sm:px-8 lg:flex-row lg:items-end">
          <div className="flex flex-wrap gap-2">
            {Object.entries(HOTSPOT_INFO).map(([key, info]) => (
              <button
                key={key}
                type="button"
                onClick={() => setHotspot(key)}
                className={`rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-semibold backdrop-blur-md transition ${
                  hotspot === key
                    ? 'border-[#F59E0B] bg-[#F59E0B] text-[#0A0E17]'
                    : 'border-white/20 bg-[#0A0E17]/60 text-white hover:bg-[#0A0E17]/85'
                }`}
              >
                {info.badge}
              </button>
            ))}
          </div>

          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0A0E17]/78 p-4 backdrop-blur-xl">
            <span className="font-mono text-[10px] font-semibold tracking-widest text-[#F59E0B] uppercase">{activeInfo.badge}</span>
            <p className="font-display mt-0.5 text-sm font-bold text-white">{activeInfo.title}</p>
            <p className="mt-1 text-xs text-slate-300">{activeInfo.body}</p>
          </div>
        </div>
      </section>

      {/* Editorial Journey Section */}
      <section id="journey" className="border-t border-white/10 bg-[#0F1522] py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <p className="font-mono text-xs font-semibold tracking-widest text-[#F59E0B] uppercase">01 / The Curriculum</p>
          <h2 className="font-display mt-2 text-3xl font-bold text-white">Engineered from enquiry to permanent licence</h2>
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ['01', 'Enroll', 'Car Learner, Car + Licence, Scooter, or Refresher.'],
              ['02', 'Match', 'Qualified instructor & dual-control vehicle paired.'],
              ['03', 'Schedule', 'Conflict-free slots with atomic credit ledger.'],
              ['04', 'Assess', '28 driving skills + road-sign practice exams.'],
              ['05', 'License', 'Guided LL/RTO workflow through final DL.'],
            ].map(([n, t, d]) => (
              <div key={n} className="rounded-2xl border border-white/10 bg-[#151D2E] p-5">
                <span className="font-mono text-xl font-bold text-[#F59E0B]">{n}</span>
                <h3 className="font-display mt-2 text-base font-bold text-white">{t}</h3>
                <p className="mt-1 text-xs text-slate-400">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Public Courses */}
      <section id="courses" className="bg-[#0A0E17] py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-semibold tracking-widest text-[#F59E0B] uppercase">02 / Live PostgreSQL Catalogue</p>
              <h2 className="font-display mt-2 text-3xl font-bold text-white">Courses built for Pune roads</h2>
            </div>
            <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F59E0B] hover:underline">
              Sign in to enroll <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {courses.map((c) => (
              <div key={c.code} className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#111827] p-6 transition hover:border-[#F59E0B]/60">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-200 uppercase">
                    {c.vehicle_type === 'CAR' ? <Car className="h-3.5 w-3.5 text-[#F59E0B]" /> : <Bike className="h-3.5 w-3.5 text-sky-400" />}
                    {c.vehicle_type}
                  </span>
                  <h3 className="font-display mt-4 text-lg font-bold text-white">{c.name}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{c.description}</p>
                </div>
                <div className="mt-5 border-t border-white/10 pt-4">
                  <p className="font-mono text-2xl font-bold text-white">
                    ₹{Number(c.price).toLocaleString('en-IN')}
                    {c.pricing_type === 'PER_LESSON' && <span className="text-xs font-normal text-slate-400"> / lesson</span>}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {c.total_lessons ? `${c.total_lessons} lessons · ` : ''}{c.duration_minutes} min each
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="safety" className="border-t border-white/10 bg-[#0F1522] py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-5 sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-start gap-3">
            <Wrench className="mt-0.5 h-5 w-5 text-[#F59E0B]" />
            <p className="text-xs text-slate-400">
              FirstGear Pune · Conceptual 3D driving city visualization (not live GPS tracking).
              <span className="ml-2 inline-flex items-center gap-1 text-emerald-400"><CheckCircle2 className="h-3 w-3" /> Dual-control fleet</span>
              <span className="ml-2 inline-flex items-center gap-1 text-sky-400"><ShieldCheck className="h-3 w-3" /> Server RBAC</span>
            </p>
          </div>
          <Link to="/login" className="rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/20">
            Access Portal →
          </Link>
        </div>
      </footer>
    </div>
  )
}

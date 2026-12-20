import { lazy, Suspense, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Car,
  ClipboardCheck,
  CreditCard,
  FileBadge2,
  FileText,
  GraduationCap,
  IndianRupee,
  Loader2,
  MessageSquarePlus,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  Wrench,
} from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '../components/EmptyState'
import { EnquiryStatusBadge, LearnerStatusBadge, VehicleBadge } from '../components/StatusBadge'
import { WebGLBoundary, isWebGLAvailable } from '../components/three/WebGLBoundary'
import { extractApiError } from '../services/api'
import { fetchDashboardSummary } from '../services/dashboard'
import { createEnquiry, fetchEnquiries } from '../services/enquiries'
import { getAnalyticsOverview } from '../services/final'
import { createLearner, fetchLearners } from '../services/learners'
import { formatDateIST } from '../utils/format'
import { EnquiryFormModal } from './enquiries/EnquiryFormModal'
import { LearnerFormModal } from './learners/LearnerFormModal'

const FirstGearCityScene = lazy(() => import('../components/three/FirstGearCityScene'))
const PIE_COLORS = ['#3478F6', '#10B981', '#FFB547', '#39D5FF']

export function DashboardPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false)
  const [learnerModalOpen, setLearnerModalOpen] = useState(false)
  const webglOk = useMemo(() => (typeof window !== 'undefined' ? isWebGLAvailable() : false), [])

  const summaryQuery = useQuery({ queryKey: ['dashboard-summary'], queryFn: fetchDashboardSummary })
  const analyticsQuery = useQuery({ queryKey: ['analytics-overview-mini'], queryFn: () => getAnalyticsOverview({ include_test_mode: true }) })
  const recentEnquiriesQuery = useQuery({ queryKey: ['enquiries', { page: 1, page_size: 5 }], queryFn: () => fetchEnquiries({ page: 1, page_size: 5 }) })
  const recentLearnersQuery = useQuery({ queryKey: ['learners', { page: 1, page_size: 5 }], queryFn: () => fetchLearners({ page: 1, page_size: 5 }) })

  const createEnquiryMutation = useMutation({
    mutationFn: (payload) => createEnquiry(payload),
    onSuccess: () => {
      toast.success('Enquiry created successfully.')
      setEnquiryModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['enquiries'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to create enquiry.')),
  })

  const createLearnerMutation = useMutation({
    mutationFn: (payload) => createLearner(payload),
    onSuccess: (learner) => {
      toast.success(`${learner.full_name} registered as a learner.`)
      setLearnerModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['learners'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to register learner.')),
  })

  const s = summaryQuery.data
  const a = analyticsQuery.data

  const kpis = [
    { label: 'Active Learners', value: s?.active_learners ?? 0, sub: `${s?.total_learners ?? 0} total profiles`, icon: GraduationCap, accent: 'from-blue-600 to-cyan-500', to: '/learners' },
    { label: 'Available Instructors', value: s?.available_instructors ?? 0, sub: `of ${s?.total_instructors ?? 0} employed`, icon: UserCheck, accent: 'from-indigo-600 to-violet-500', to: '/instructors' },
    { label: 'Available Fleet', value: s?.available_vehicles ?? 0, sub: `${s?.car_count ?? 0} cars · ${s?.scooter_count ?? 0} scooters`, icon: Car, accent: 'from-sky-500 to-blue-600', to: '/vehicles' },
    { label: 'Enquiry Conversion', value: `${(s?.conversion_rate ?? 0).toFixed(1)}%`, sub: `${s?.converted_enquiries ?? 0}/${s?.total_enquiries ?? 0} converted`, icon: TrendingUp, accent: 'from-emerald-500 to-teal-500', to: '/enquiries' },
    { label: 'Outstanding Fees', value: `₹${Number(a?.financial?.outstanding_balance ?? 0).toLocaleString('en-IN')}`, sub: `Manual ₹${Number(a?.financial?.manual_collected ?? 0).toLocaleString('en-IN')} · Test ₹${Number(a?.financial?.test_mode_collected ?? 0).toLocaleString('en-IN')}`, icon: IndianRupee, accent: 'from-amber-500 to-orange-500', to: '/payments' },
    { label: 'Completed Practical', value: s?.completed_practical_lessons ?? 0, sub: `${s?.learners_assessed_ready ?? 0} assessed ready`, icon: ClipboardCheck, accent: 'from-teal-500 to-emerald-600', to: '/progress' },
    { label: 'First-Attempt Pass', value: `${a?.licences?.first_attempt_pass_rate ?? 0}%`, sub: `${a?.licences?.first_attempt_passed ?? 0}P / ${a?.licences?.first_attempt_failed ?? 0}F RTO tests`, icon: ShieldCheck, accent: 'from-violet-600 to-fuchsia-500', to: '/licences' },
    { label: 'Active Enrollments', value: s?.active_enrollments ?? 0, sub: `${s?.active_courses ?? 0} active courses`, icon: CreditCard, accent: 'from-cyan-500 to-blue-600', to: '/enrollments' },
  ]

  const alerts = [
    { label: 'Pending Doc Verifications', count: s?.pending_document_verifications ?? 0, icon: FileText, to: '/documents', tone: 'text-orange-700 bg-orange-50 border-orange-200' },
    { label: 'LL Expiring (30d)', count: s?.upcoming_ll_expirations ?? 0, icon: FileBadge2, to: '/licences', tone: 'text-rose-700 bg-rose-50 border-rose-200' },
    { label: 'Upcoming RTO Tests', count: s?.upcoming_rto_tests ?? 0, icon: CalendarClock, to: '/licences', tone: 'text-sky-700 bg-sky-50 border-sky-200' },
    { label: 'Fleet Maintenance / Breakdown', count: (s?.maintenance_vehicles ?? 0) + (s?.breakdown_vehicles ?? 0), icon: Wrench, to: '/fleet', tone: 'text-amber-800 bg-amber-50 border-amber-200' },
  ]

  return (
    <div className="space-y-6">
      {/* Dark Carbon-Obsidian Operations Hero with Live Compact 3D City */}
      <section className="overflow-hidden rounded-2xl border border-[#1f293d] bg-gradient-to-br from-[#0A0E17] via-[#111827] to-[#1A1612] text-white shadow-xl">
        <div className="grid grid-cols-1 items-center gap-6 p-5 lg:grid-cols-12 lg:p-6">
          <div className="space-y-4 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-1 font-mono text-[10px] font-semibold tracking-widest text-[#F59E0B] uppercase">
              <Sparkles className="h-3.5 w-3.5" /> Live Telemetry Deck
            </span>
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                FirstGear Command Centre
              </h2>
              <p className="mt-1.5 max-w-xl text-sm text-slate-300">
                Real-time PostgreSQL overview across enquiries, learners, fleet readiness, payments, and RTO progress.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEnquiryModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-2.5 text-xs font-bold text-[#0A0E17] shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
              >
                <Plus className="h-4 w-4" /> New Enquiry
              </button>
              <button
                type="button"
                onClick={() => setLearnerModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15"
              >
                <UserPlus className="h-4 w-4" /> Register Learner
              </button>
              <Link
                to="/payments"
                className="inline-flex items-center gap-2 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-4 py-2.5 text-xs font-semibold text-[#F59E0B] transition hover:bg-[#F59E0B]/20"
              >
                <CreditCard className="h-4 w-4" /> Payments
              </Link>
              <Link
                to="/users"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
              >
                Provision Logins
              </Link>
            </div>
          </div>

          {/* Compact 3D Operations City Preview */}
          <div className="relative h-52 overflow-hidden rounded-xl border border-white/10 bg-[#0b1628] shadow-inner lg:col-span-5 lg:h-56">
            {webglOk ? (
              <WebGLBoundary fallback={<div className="fg-road-fallback h-full w-full" />}>
                <Suspense fallback={<div className="fg-road-fallback h-full w-full" />}>
                  <FirstGearCityScene isNight={true} quality="low" skipIntro compact />
                </Suspense>
              </WebGLBoundary>
            ) : (
              <div className="fg-road-fallback flex h-full items-center justify-center text-xs text-slate-300">
                FirstGear City Preview
              </div>
            )}
            <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 flex items-center justify-between rounded-lg bg-[#07111F]/80 px-3 py-1.5 text-[10px] text-slate-300 backdrop-blur-sm">
              <span>Conceptual 3D city (not live GPS)</span>
              <span className="font-semibold text-[#39D5FF]">{s?.available_vehicles ?? 0} fleet ready</span>
            </div>
          </div>
        </div>
      </section>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k, idx) => {
          const Icon = k.icon
          return (
            <motion.div
              key={k.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.03 }}
            >
              <Link
                to={k.to}
                className="group block rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#3478F6]/40 hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500">{k.label}</p>
                    <p className="font-display mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
                      {summaryQuery.isLoading ? '—' : k.value}
                    </p>
                  </div>
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${k.accent} text-white shadow-sm`}>
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-2.5 truncate text-[11px] text-slate-500">{k.sub}</p>
              </Link>
            </motion.div>
          )
        })}
      </div>

      {/* Live Alerts Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {alerts.map((al) => {
          const Icon = al.icon
          return (
            <Link key={al.label} to={al.to} className={`flex items-center justify-between rounded-xl border px-4 py-3 transition hover:shadow-xs ${al.tone}`}>
              <div className="flex items-center gap-2.5">
                {al.count > 0 ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <Icon className="h-4 w-4 shrink-0 opacity-75" />}
                <span className="text-xs font-semibold">{al.label}</span>
              </div>
              <span className="font-display text-lg font-bold">{al.count}</span>
            </Link>
          )
        })}
      </section>

      {/* Embedded Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">Course Enrollment Value</h3>
              <p className="text-xs text-slate-500">Live PostgreSQL totals excluding government pass-through fees.</p>
            </div>
            <Link to="/analytics" className="text-xs font-semibold text-[#3478F6] hover:underline">Full Analytics →</Link>
          </div>
          {(a?.revenue_by_course || []).length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400">No active enrollments yet.</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={a.revenue_by_course}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="course" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
                  <Bar dataKey="revenue" fill="#14171F" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-5">
          <h3 className="font-display text-base font-bold text-slate-900">Enquiry Sources</h3>
          <p className="mb-2 text-xs text-slate-500">Distribution across phone, WhatsApp, and walk-ins.</p>
          {(a?.enquiries?.by_source || []).length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400">No enquiries recorded yet.</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={a.enquiries.by_source} dataKey="count" nameKey="source" cx="50%" cy="50%" innerRadius={48} outerRadius={78} label>
                    {a.enquiries.by_source.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Recent Enquiries & Learners */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h3 className="font-display text-base font-bold text-slate-900">Recent Enquiries</h3>
            <Link to="/enquiries" className="inline-flex items-center gap-1 text-xs font-semibold text-[#3478F6] hover:underline">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentEnquiriesQuery.isLoading ? (
            <div className="flex items-center justify-center py-10 text-xs text-slate-500"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading...</div>
          ) : !recentEnquiriesQuery.data?.items?.length ? (
            <EmptyState icon={MessageSquarePlus} title="No enquiries yet" description="Add your first lead to get started." />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentEnquiriesQuery.data.items.map((enquiry) => (
                <div key={enquiry.id} onClick={() => navigate('/enquiries')} className="flex cursor-pointer items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{enquiry.full_name}</p>
                    <p className="text-xs text-slate-500">{enquiry.phone} · {formatDateIST(enquiry.created_at)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <VehicleBadge vehicle={enquiry.interested_vehicle} />
                    <EnquiryStatusBadge status={enquiry.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h3 className="font-display text-base font-bold text-slate-900">Recent Learners</h3>
            <Link to="/learners" className="inline-flex items-center gap-1 text-xs font-semibold text-[#3478F6] hover:underline">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentLearnersQuery.isLoading ? (
            <div className="flex items-center justify-center py-10 text-xs text-slate-500"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading...</div>
          ) : !recentLearnersQuery.data?.items?.length ? (
            <EmptyState icon={GraduationCap} title="No learners yet" description="Convert an enquiry or register directly." />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentLearnersQuery.data.items.map((learner) => (
                <Link key={learner.id} to={`/learners/${learner.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{learner.full_name}</p>
                    <p className="text-xs text-slate-500">{learner.phone} · {formatDateIST(learner.created_at)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <VehicleBadge vehicle={learner.preferred_vehicle} />
                    <LearnerStatusBadge status={learner.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <EnquiryFormModal open={enquiryModalOpen} isSubmitting={createEnquiryMutation.isPending} onClose={() => setEnquiryModalOpen(false)} onSubmitCreate={(p) => createEnquiryMutation.mutate(p)} onSubmitUpdate={() => {}} />
      <LearnerFormModal open={learnerModalOpen} isSubmitting={createLearnerMutation.isPending} onClose={() => setLearnerModalOpen(false)} onSubmitCreate={(p) => createLearnerMutation.mutate(p)} onSubmitUpdate={() => {}} />
    </div>
  )
}

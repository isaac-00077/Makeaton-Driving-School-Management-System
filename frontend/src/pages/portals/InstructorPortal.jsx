import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Car, CheckCircle2, Loader2, LogOut, Play, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { NotificationBell } from '../../components/NotificationBell'
import { useAuth } from '../../context/AuthContext'
import { extractApiError } from '../../services/api'
import {
  getInstructorDashboard,
  instructorCompleteLesson,
  instructorStartLesson,
  reportVehicleIssue,
} from '../../services/final'
import { formatDateTimeIST } from '../../utils/format'

export function InstructorPortal() {
  const { user, logout } = useAuth()
  const qc = useQueryClient()
  const dashQuery = useQuery({ queryKey: ['instructor-portal'], queryFn: getInstructorDashboard })

  const startMut = useMutation({
    mutationFn: (id) => instructorStartLesson(id),
    onSuccess: () => { toast.success('Lesson started.'); qc.invalidateQueries({ queryKey: ['instructor-portal'] }) },
    onError: (e) => toast.error(extractApiError(e)),
  })
  const completeMut = useMutation({
    mutationFn: (id) => instructorCompleteLesson(id, { notes: 'Completed from Instructor Cockpit' }),
    onSuccess: () => { toast.success('Lesson completed & 1 credit consumed.'); qc.invalidateQueries({ queryKey: ['instructor-portal'] }) },
    onError: (e) => toast.error(extractApiError(e)),
  })
  const issueMut = useMutation({
    mutationFn: ({ vehicle_id, description }) =>
      reportVehicleIssue({
        vehicle_id,
        maintenance_type: 'BREAKDOWN',
        status: 'IN_PROGRESS',
        service_date: new Date().toISOString().slice(0, 10),
        cost: 0,
        description,
        mark_vehicle_unavailable: true,
      }),
    onSuccess: () => { toast.success('Vehicle issue reported to Admin.'); qc.invalidateQueries({ queryKey: ['instructor-portal'] }) },
    onError: (e) => toast.error(extractApiError(e)),
  })

  const d = dashQuery.data

  return (
    <div className="min-h-screen bg-[#F5F7FB] pb-16">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/10 bg-[#07111F] px-4 text-white sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#3478F6] text-white"><Car className="h-5 w-5" /></div>
          <div>
            <p className="font-display text-sm font-bold tracking-tight">INSTRUCTOR COCKPIT</p>
            <p className="text-[11px] text-slate-400">{user?.full_name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-white/10"><NotificationBell /></div>
          <button type="button" onClick={logout} className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10">
            <LogOut className="h-3.5 w-3.5" /> Logout
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
          Safety reminder: Please use Instructor Cockpit only between lessons when safely parked — never while driving.
        </p>

        {dashQuery.isLoading || !d ? (
          <div className="flex items-center justify-center py-20 text-sm text-slate-500"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading cockpit...</div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"><p className="text-xs text-slate-500">Assigned Lessons</p><p className="font-display mt-1 text-2xl font-bold text-slate-900">{d.stats.assigned_lessons}</p></motion.div>
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"><p className="text-xs text-slate-500">Completed</p><p className="font-display mt-1 text-2xl font-bold text-emerald-700">{d.stats.completed_lessons}</p></motion.div>
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"><p className="text-xs text-slate-500">Teaching Hours</p><p className="font-display mt-1 text-2xl font-bold text-[#3478F6]">{d.stats.teaching_hours}h</p></motion.div>
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"><p className="text-xs text-slate-500">Est. Earnings</p><p className="font-display mt-1 text-2xl font-bold text-slate-900">₹{d.stats.estimated_earnings.toFixed(0)}</p></motion.div>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 font-display text-base font-bold text-slate-900">Lesson Timeline</h2>
              {d.lessons.length === 0 ? <p className="text-xs text-slate-500">No assigned lessons.</p> : (
                <div className="space-y-3">
                  {d.lessons.map((l) => (
                    <div key={l.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-display text-sm font-bold text-slate-900">{l.learner_name}</p>
                          <p className="text-xs text-slate-600">{formatDateTimeIST(l.start_time)}</p>
                          <p className="text-xs text-slate-500">{l.vehicle_label} {l.pickup_address && `· Pickup: ${l.pickup_address}`}</p>
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">{l.status}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {l.status === 'SCHEDULED' && (
                          <button type="button" onClick={() => startMut.mutate(l.id)} className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-semibold text-white">
                            <Play className="h-3.5 w-3.5" /> Start Lesson
                          </button>
                        )}
                        {l.status === 'IN_PROGRESS' && (
                          <button type="button" onClick={() => completeMut.mutate(l.id)} className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#22C55E] px-4 py-2 text-xs font-semibold text-white">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Complete Lesson
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const desc = window.prompt('Describe vehicle issue (will flag vehicle UNAVAILABLE):')
                            if (desc) issueMut.mutate({ vehicle_id: l.vehicle_id, description: desc })
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
                        >
                          <Wrench className="h-3.5 w-3.5" /> Report Issue
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 font-display text-base font-bold text-slate-900">My Payroll History</h2>
              {d.payrolls.length === 0 ? <p className="text-xs text-slate-500">No payroll records generated yet.</p> : (
                <div className="divide-y divide-slate-100 text-xs">
                  {d.payrolls.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-2.5">
                      <span>{p.period_start} → {p.period_end} ({p.total_hours}h)</span>
                      <span className="font-semibold">₹{p.final_payable.toFixed(2)} · {p.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Car, CheckCircle2, Loader2, LogOut, Play } from 'lucide-react'
import { toast } from 'sonner'
import { NotificationBell } from '../../components/NotificationBell'
import { useAuth } from '../../context/AuthContext'
import { extractApiError } from '../../services/api'
import {
  getInstructorDashboard,
  instructorCompleteLesson,
  instructorStartLesson,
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
    mutationFn: (id) => instructorCompleteLesson(id, { notes: 'Completed by instructor portal' }),
    onSuccess: () => { toast.success('Lesson completed & 1 credit consumed.'); qc.invalidateQueries({ queryKey: ['instructor-portal'] }) },
    onError: (e) => toast.error(extractApiError(e)),
  })

  const d = dashQuery.data

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white"><Car className="h-5 w-5" /></div>
          <div>
            <p className="text-sm font-semibold text-slate-900">FirstGear Instructor Portal</p>
            <p className="text-[11px] text-slate-500">{user?.full_name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <button type="button" onClick={logout} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <LogOut className="h-3.5 w-3.5" /> Logout
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {dashQuery.isLoading || !d ? (
          <div className="flex items-center justify-center py-20 text-sm text-slate-500"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading schedule...</div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">Assigned Lessons</p><p className="text-2xl font-semibold">{d.stats.assigned_lessons}</p></div>
              <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">Completed</p><p className="text-2xl font-semibold text-emerald-700">{d.stats.completed_lessons}</p></div>
              <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">Teaching Hours</p><p className="text-2xl font-semibold text-blue-700">{d.stats.teaching_hours}h</p></div>
              <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">Est. Earnings</p><p className="text-2xl font-semibold">₹{d.stats.estimated_earnings.toFixed(0)}</p></div>
            </div>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Assigned Lessons</h2>
              {d.lessons.length === 0 ? <p className="text-xs text-slate-500">No assigned lessons.</p> : (
                <div className="divide-y divide-slate-100">
                  {d.lessons.map((l) => (
                    <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{l.learner_name} · {formatDateTimeIST(l.start_time)}</p>
                        <p className="text-slate-500">{l.vehicle_label} {l.pickup_address && `· Pickup: ${l.pickup_address}`}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">{l.status}</span>
                        {l.status === 'SCHEDULED' && (
                          <button type="button" onClick={() => startMut.mutate(l.id)} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-white"><Play className="h-3 w-3" /> Start</button>
                        )}
                        {l.status === 'IN_PROGRESS' && (
                          <button type="button" onClick={() => completeMut.mutate(l.id)} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-white"><CheckCircle2 className="h-3 w-3" /> Complete</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-base font-semibold text-slate-900">My Payroll History</h2>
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

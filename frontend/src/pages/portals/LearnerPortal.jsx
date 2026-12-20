import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Car, Loader2, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { NotificationBell } from '../../components/NotificationBell'
import { RazorpayPayButton } from '../../components/RazorpayPayButton'
import { LicenceStatusBadge, ReadinessBadge } from '../../components/StatusBadge'
import { useAuth } from '../../context/AuthContext'
import { extractApiError } from '../../services/api'
import { getLearnerDashboard, learnerCancelLesson } from '../../services/final'
import { formatDateTimeIST } from '../../utils/format'

export function LearnerPortal() {
  const { user, logout } = useAuth()
  const qc = useQueryClient()
  const [customAmt, setCustomAmt] = useState('')

  const dashQuery = useQuery({ queryKey: ['learner-portal'], queryFn: getLearnerDashboard })
  const cancelMut = useMutation({
    mutationFn: ({ id, reason }) => learnerCancelLesson(id, reason),
    onSuccess: () => { toast.success('Lesson cancelled.'); qc.invalidateQueries({ queryKey: ['learner-portal'] }) },
    onError: (e) => toast.error(extractApiError(e)),
  })

  const d = dashQuery.data

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white"><Car className="h-5 w-5" /></div>
          <div>
            <p className="text-sm font-semibold text-slate-900">FirstGear Learner Portal</p>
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
          <div className="flex items-center justify-center py-20 text-sm text-slate-500"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading your dashboard...</div>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Welcome, {d.learner.full_name}</h1>
              <p className="text-sm text-slate-500">
                Instructor: {d.learner.assigned_instructor || 'Unassigned'} · Vehicle: {d.learner.assigned_vehicle || 'Unassigned'}
              </p>
            </div>

            {d.enrollments.map((enr) => (
              <section key={enr.id} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">{enr.course_name}</h2>
                    <p className="text-xs text-slate-500">{enr.vehicle_type} · {enr.duration_minutes} min lessons · {enr.status}</p>
                  </div>
                  <ReadinessBadge status={enr.latest_readiness} />
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Completed</p><p className="text-xl font-semibold text-emerald-700">{enr.completed_practical_lessons}/{enr.total_lessons}</p></div>
                  <div className="rounded-lg bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Available Credits</p><p className="text-xl font-semibold text-blue-700">{enr.available_lessons}</p></div>
                  <div className="rounded-lg bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Reserved</p><p className="text-xl font-semibold text-amber-700">{enr.reserved_lessons}</p></div>
                  <div className="rounded-lg bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Balance Due</p><p className="text-xl font-semibold text-rose-700">₹{Number(enr.billing.outstanding_balance).toFixed(0)}</p></div>
                </div>

                {Number(enr.billing.outstanding_balance) > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/50 p-3">
                    <RazorpayPayButton
                      enrollmentId={enr.id}
                      amount={Math.min(Number(enr.billing.half_installment_suggested), Number(enr.billing.outstanding_balance))}
                      installmentLabel="Installment"
                      label={`Pay ₹${Math.min(Number(enr.billing.half_installment_suggested), Number(enr.billing.outstanding_balance)).toFixed(0)} (Test Mode)`}
                      onSuccess={() => qc.invalidateQueries({ queryKey: ['learner-portal'] })}
                    />
                    <input type="number" min="1" placeholder="Other ₹" value={customAmt} onChange={(e) => setCustomAmt(e.target.value)} className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs" />
                    {customAmt && (
                      <RazorpayPayButton
                        enrollmentId={enr.id}
                        amount={customAmt}
                        label="Pay Custom"
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-medium text-blue-700"
                        onSuccess={() => { setCustomAmt(''); qc.invalidateQueries({ queryKey: ['learner-portal'] }) }}
                      />
                    )}
                  </div>
                )}
              </section>
            ))}

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">My Lessons</h3>
              {d.lessons.length === 0 ? <p className="text-xs text-slate-500">No lessons scheduled yet.</p> : (
                <div className="divide-y divide-slate-100">
                  {d.lessons.map((l) => (
                    <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                      <div>
                        <p className="font-medium text-slate-900">{formatDateTimeIST(l.start_time)}</p>
                        <p className="text-slate-500">{l.instructor_name} · {l.vehicle_label}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">{l.status}</span>
                        {l.status === 'SCHEDULED' && (
                          <button
                            type="button"
                            onClick={() => {
                              const reason = window.prompt('Reason for cancelling (free >=3h before):')
                              if (reason) cancelMut.mutate({ id: l.id, reason })
                            }}
                            className="rounded border border-red-200 bg-red-50 px-2 py-1 text-red-700"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="mb-2 text-sm font-semibold text-slate-900">Licence Status</h3>
                {d.licence_applications.length === 0 ? <p className="text-xs text-slate-500">No licence application started.</p> : d.licence_applications.map((a) => (
                  <div key={a.id} className="flex items-center justify-between py-1.5 text-xs">
                    <span>{a.licence_category} ({a.service_mode})</span>
                    <LicenceStatusBadge status={a.status} />
                  </div>
                ))}
              </section>
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="mb-2 text-sm font-semibold text-slate-900">Theory Mock Tests</h3>
                {d.theory_attempts.length === 0 ? <p className="text-xs text-slate-500">No mock test attempts yet.</p> : d.theory_attempts.slice(0, 5).map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-1.5 text-xs">
                    <span>{t.test_name}</span>
                    <span className="font-semibold">{t.score_percentage != null ? `${Number(t.score_percentage).toFixed(0)}%` : t.status}</span>
                  </div>
                ))}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

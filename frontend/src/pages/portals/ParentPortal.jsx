import { useQuery } from '@tanstack/react-query'
import { Car, Loader2, LogOut } from 'lucide-react'
import { NotificationBell } from '../../components/NotificationBell'
import { LicenceStatusBadge, ReadinessBadge } from '../../components/StatusBadge'
import { useAuth } from '../../context/AuthContext'
import { getParentDashboard } from '../../services/final'
import { formatDateTimeIST } from '../../utils/format'

export function ParentPortal() {
  const { user, logout } = useAuth()
  const query = useQuery({ queryKey: ['parent-portal'], queryFn: getParentDashboard })
  const learners = query.data?.linked_learners || []

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white"><Car className="h-5 w-5" /></div>
          <div>
            <p className="text-sm font-semibold text-slate-900">FirstGear Parent Portal (Read-Only)</p>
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
        {query.isLoading ? (
          <div className="flex items-center justify-center py-20 text-sm text-slate-500"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading linked learner progress...</div>
        ) : learners.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No active learner links are assigned to this parent account.</div>
        ) : (
          learners.map((item) => (
            <div key={item.learner.id} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-xl font-semibold text-slate-900">{item.learner.full_name}</h2>
              <p className="text-xs text-slate-500">Read-only summary. Identity documents and signatures are hidden for privacy.</p>

              {item.enrollments.map((e) => (
                <div key={e.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{e.course_name}</p>
                    <ReadinessBadge status={e.latest_readiness} />
                  </div>
                  <p className="mt-1 text-slate-600">
                    Lessons completed: <b>{e.completed_practical_lessons}/{e.total_lessons}</b> · Fee balance: <b>₹{Number(e.billing.outstanding_balance).toFixed(2)}</b>
                  </p>
                </div>
              ))}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="mb-1 text-xs font-semibold text-slate-600 uppercase">Recent / Upcoming Lessons</h3>
                  {item.lessons.slice(0, 5).map((l) => (
                    <p key={l.id} className="py-1 text-xs text-slate-700">{formatDateTimeIST(l.start_time)} — <b>{l.status}</b></p>
                  ))}
                </div>
                <div>
                  <h3 className="mb-1 text-xs font-semibold text-slate-600 uppercase">Licence Status</h3>
                  {item.licence_applications.length === 0 ? <p className="text-xs text-slate-400">No application yet.</p> : item.licence_applications.map((a) => (
                    <div key={a.id} className="py-1"><LicenceStatusBadge status={a.status} /></div>
                  ))}
                </div>
              </div>
            </div>
          ))
        )}
      </main>
    </div>
  )
}

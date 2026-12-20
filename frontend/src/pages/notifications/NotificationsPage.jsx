import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../../context/AuthContext'
import { extractApiError } from '../../services/api'
import { generateDueReminders, listNotifications, markAllNotificationsRead, markNotificationRead } from '../../services/final'
import { formatDateTimeIST } from '../../utils/format'

export function NotificationsPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const query = useQuery({ queryKey: ['notifications'], queryFn: () => listNotifications(false) })
  const inv = () => {
    qc.invalidateQueries({ queryKey: ['notifications'] })
    qc.invalidateQueries({ queryKey: ['notifications-unread'] })
  }

  const readMut = useMutation({ mutationFn: markNotificationRead, onSuccess: inv })
  const allMut = useMutation({ mutationFn: markAllNotificationsRead, onSuccess: inv })
  const remMut = useMutation({
    mutationFn: generateDueReminders,
    onSuccess: (res) => { toast.success(`Generated ${res.created} new reminder(s).`); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Notifications &amp; Reminders</h2>
          <p className="text-sm text-slate-500">Persistent in-app notifications (no external SMS/WhatsApp claimed).</p>
        </div>
        <div className="flex gap-2">
          {user?.role === 'ADMIN' && (
            <button type="button" onClick={() => remMut.mutate()} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700">
              <RefreshCw className="h-3.5 w-3.5" /> Generate Due Reminders
            </button>
          )}
          <button type="button" onClick={() => allMut.mutate()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700">
            <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
          </button>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {(query.data || []).length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            <Bell className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            No notifications right now.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {query.data.map((n) => (
              <div key={n.id} className={`flex flex-wrap items-center justify-between gap-3 p-4 ${!n.read_at ? 'bg-blue-50/40' : ''}`}>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-600">{n.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{n.notification_type} · {formatDateTimeIST(n.created_at)}</p>
                </div>
                {!n.read_at && (
                  <button type="button" onClick={() => readMut.mutate(n.id)} className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

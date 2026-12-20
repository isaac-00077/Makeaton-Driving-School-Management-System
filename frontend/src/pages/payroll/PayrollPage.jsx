import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Plus, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../../components/Modal'
import { extractApiError } from '../../services/api'
import { approvePayroll, generatePayroll, listPayrolls, payPayroll } from '../../services/final'
import { fetchInstructors } from '../../services/instructors'

export function PayrollPage() {
  const qc = useQueryClient()
  const [modalOpen, setModalOpen] = useState(false)
  const today = new Date().toISOString().slice(0, 10)
  const monthStart = `${today.slice(0, 7)}-01`
  const [form, setForm] = useState({ instructor_id: '', period_start: monthStart, period_end: today, adjustments: '0', notes: '' })

  const instructorsQuery = useQuery({ queryKey: ['instructors', { page_size: 100 }], queryFn: () => fetchInstructors({ page_size: 100 }) })
  const payrollsQuery = useQuery({ queryKey: ['payrolls'], queryFn: () => listPayrolls() })
  const instructors = instructorsQuery.data?.items || instructorsQuery.data || []

  const inv = () => qc.invalidateQueries({ queryKey: ['payrolls'] })
  const genMut = useMutation({
    mutationFn: () => generatePayroll({ ...form, adjustments: Number(form.adjustments || 0) }),
    onSuccess: () => { toast.success('Payroll draft generated from completed lessons.'); setModalOpen(false); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })
  const appMut = useMutation({
    mutationFn: approvePayroll,
    onSuccess: () => { toast.success('Payroll approved.'); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })
  const payMut = useMutation({
    mutationFn: (id) => payPayroll(id, { payment_date: today }),
    onSuccess: () => { toast.success('Payroll marked paid.'); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Instructor Payroll</h2>
          <p className="text-sm text-slate-500">Calculated strictly from uncompensated COMPLETED lessons with snapshotted hourly rates.</p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700">
          <Plus className="h-4 w-4" /> Generate Payroll
        </button>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {(payrollsQuery.data || []).length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No payroll records generated yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Instructor</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Lessons / Hrs</th>
                  <th className="px-4 py-3">Rate Snapshot</th>
                  <th className="px-4 py-3">Final Payable</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payrollsQuery.data.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.instructor_name}</td>
                    <td className="px-4 py-3">{p.period_start} → {p.period_end}</td>
                    <td className="px-4 py-3">{p.completed_lessons_count} / {Number(p.total_hours).toFixed(2)}h</td>
                    <td className="px-4 py-3">₹{Number(p.hourly_rate_snapshot).toFixed(2)}/h</td>
                    <td className="px-4 py-3 font-semibold">₹{Number(p.final_payable).toFixed(2)}</td>
                    <td className="px-4 py-3"><span className="rounded bg-slate-100 px-2 py-0.5 font-medium">{p.status}</span></td>
                    <td className="px-4 py-3 text-right">
                      {p.status === 'DRAFT' && (
                        <button type="button" onClick={() => appMut.mutate(p.id)} className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 font-medium text-blue-700"><CheckCircle2 className="h-3 w-3" /> Approve</button>
                      )}
                      {p.status === 'APPROVED' && (
                        <button type="button" onClick={() => payMut.mutate(p.id)} className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-medium text-emerald-700"><Wallet className="h-3 w-3" /> Mark Paid</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Generate Instructor Payroll">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); genMut.mutate() }}>
          <select required value={form.instructor_id} onChange={(e) => setForm((p) => ({ ...p, instructor_id: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select instructor *</option>
            {instructors.map((i) => <option key={i.id} value={i.id}>{i.full_name} (₹{Number(i.hourly_rate).toFixed(0)}/h)</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-slate-600">Period Start</label><input type="date" required value={form.period_start} onChange={(e) => setForm((p) => ({ ...p, period_start: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
            <div><label className="text-xs text-slate-600">Period End</label><input type="date" required value={form.period_end} onChange={(e) => setForm((p) => ({ ...p, period_end: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
          </div>
          <input type="number" step="0.01" placeholder="Authorized adjustment (+/-)" value={form.adjustments} onChange={(e) => setForm((p) => ({ ...p, adjustments: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Notes" value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2"><button type="submit" disabled={genMut.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Generate</button></div>
        </form>
      </Modal>
    </div>
  )
}

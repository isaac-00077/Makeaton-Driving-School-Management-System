import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Plus, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../../components/Modal'
import { extractApiError } from '../../services/api'
import {
  createExpense,
  createFine,
  createMaintenance,
  createVehicleDoc,
  listExpenses,
  listFines,
  listMaintenance,
  listVehicleDocs,
  updateMaintenance,
} from '../../services/final'
import { fetchVehicles } from '../../services/vehicles'

export function FleetPage() {
  const qc = useQueryClient()
  const [tab, setTab] = useState('maintenance') // maintenance | docs | expenses | fines
  const [modalType, setModalType] = useState(null)

  const [mForm, setMForm] = useState({ vehicle_id: '', maintenance_type: 'ROUTINE', status: 'SCHEDULED', service_date: new Date().toISOString().slice(0, 10), cost: '0', service_provider: '', description: '' })
  const [dForm, setDForm] = useState({ vehicle_id: '', document_type: 'INSURANCE', document_number: '', expiry_date: '' })
  const [eForm, setEForm] = useState({ vehicle_id: '', category: 'FUEL', expense_date: new Date().toISOString().slice(0, 10), amount: '', fuel_type: 'PETROL', quantity: '', odometer_reading: '', notes: '' })
  const [fForm, setFForm] = useState({ vehicle_id: '', violation_time: '', fine_reference: '', amount: '', description: '' })

  const vehiclesQuery = useQuery({ queryKey: ['vehicles', { page_size: 100 }], queryFn: () => fetchVehicles({ page_size: 100 }) })
  const maintQuery = useQuery({ queryKey: ['fleet-maintenance'], queryFn: () => listMaintenance() })
  const docsQuery = useQuery({ queryKey: ['fleet-docs'], queryFn: () => listVehicleDocs() })
  const expQuery = useQuery({ queryKey: ['fleet-expenses'], queryFn: () => listExpenses() })
  const finesQuery = useQuery({ queryKey: ['fleet-fines'], queryFn: listFines })

  const vehicles = vehiclesQuery.data?.items || vehiclesQuery.data || []

  const inv = () => {
    qc.invalidateQueries({ queryKey: ['fleet-maintenance'] })
    qc.invalidateQueries({ queryKey: ['fleet-docs'] })
    qc.invalidateQueries({ queryKey: ['fleet-expenses'] })
    qc.invalidateQueries({ queryKey: ['fleet-fines'] })
    qc.invalidateQueries({ queryKey: ['vehicles'] })
    qc.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const mMut = useMutation({
    mutationFn: () => createMaintenance({ ...mForm, cost: Number(mForm.cost || 0) }),
    onSuccess: () => { toast.success('Maintenance record saved.'); setModalType(null); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })
  const mCompleteMut = useMutation({
    mutationFn: (id) => updateMaintenance(id, { status: 'COMPLETED' }),
    onSuccess: () => { toast.success('Marked completed; vehicle returned to AVAILABLE.'); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })
  const dMut = useMutation({
    mutationFn: () => createVehicleDoc({ ...dForm, expiry_date: dForm.expiry_date || null }),
    onSuccess: () => { toast.success('Vehicle document saved.'); setModalType(null); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })
  const eMut = useMutation({
    mutationFn: () =>
      createExpense({
        ...eForm,
        vehicle_id: eForm.vehicle_id || null,
        amount: Number(eForm.amount),
        quantity: eForm.quantity ? Number(eForm.quantity) : null,
        odometer_reading: eForm.odometer_reading ? Number(eForm.odometer_reading) : null,
      }),
    onSuccess: () => { toast.success('Operating expense recorded.'); setModalType(null); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })
  const fMut = useMutation({
    mutationFn: () => createFine({ ...fForm, violation_time: new Date(fForm.violation_time).toISOString(), amount: Number(fForm.amount) }),
    onSuccess: () => { toast.success('Traffic fine logged.'); setModalType(null); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Fleet Maintenance &amp; Expenses</h2>
          <p className="text-sm text-slate-500">Maintenance schedules, compliance documents, unified fuel/operating expenses, and traffic fines.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[['maintenance', 'Maintenance'], ['docs', 'Documents'], ['expenses', 'Expenses'], ['fines', 'Traffic Fines']].map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${tab === k ? 'bg-blue-600 text-white' : 'border border-slate-300 bg-white text-slate-700'}`}>
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {tab === 'maintenance' && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><Wrench className="h-4 w-4 text-blue-600" /> Maintenance History ({(maintQuery.data || []).length})</h3>
            <button type="button" onClick={() => setModalType('maint')} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white"><Plus className="h-3.5 w-3.5" /> Add Record</button>
          </div>
          <div className="divide-y divide-slate-100">
            {(maintQuery.data || []).length === 0 ? <p className="p-6 text-center text-xs text-slate-500">No maintenance records yet.</p> : maintQuery.data.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">{m.vehicle_label} · {m.maintenance_type}</p>
                  <p className="text-slate-500">{m.service_date} · ₹{Number(m.cost).toFixed(2)} {m.service_provider && `· ${m.service_provider}`}</p>
                  {m.description && <p className="text-slate-600">{m.description}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">{m.status}</span>
                  {m.status !== 'COMPLETED' && (
                    <button type="button" onClick={() => mCompleteMut.mutate(m.id)} className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-medium text-emerald-700">Complete</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'docs' && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold">Vehicle Compliance Documents ({(docsQuery.data || []).length})</h3>
            <button type="button" onClick={() => setModalType('doc')} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white"><Plus className="h-3.5 w-3.5" /> Add Document</button>
          </div>
          <div className="divide-y divide-slate-100">
            {(docsQuery.data || []).length === 0 ? <p className="p-6 text-center text-xs text-slate-500">No vehicle documents tracked yet.</p> : docsQuery.data.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-xs">
                <div><p className="font-semibold text-slate-900">{d.vehicle_label} · {d.document_type}</p><p className="text-slate-500">No: {d.document_number}</p></div>
                <span className="text-slate-600">Expires: {d.expiry_date || '—'}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'expenses' && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold">Fuel &amp; Operating Expenses ({(expQuery.data || []).length})</h3>
            <button type="button" onClick={() => setModalType('exp')} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white"><Plus className="h-3.5 w-3.5" /> Add Expense</button>
          </div>
          <div className="divide-y divide-slate-100">
            {(expQuery.data || []).length === 0 ? <p className="p-6 text-center text-xs text-slate-500">No expenses logged yet.</p> : expQuery.data.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">{e.category} · {e.vehicle_label || 'General School'}</p>
                  <p className="text-slate-500">{e.expense_date} {e.notes && `· ${e.notes}`}</p>
                </div>
                <span className="font-semibold text-slate-900">₹{Number(e.amount).toFixed(2)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'fines' && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="h-4 w-4 text-amber-600" /> Traffic Fines ({(finesQuery.data || []).length})</h3>
            <button type="button" onClick={() => setModalType('fine')} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white"><Plus className="h-3.5 w-3.5" /> Log Fine</button>
          </div>
          <div className="divide-y divide-slate-100">
            {(finesQuery.data || []).length === 0 ? <p className="p-6 text-center text-xs text-slate-500">No traffic fines recorded.</p> : finesQuery.data.map((f) => (
              <div key={f.id} className="p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">{f.vehicle_label} · {f.fine_reference}</p>
                  <span className="font-semibold text-rose-700">₹{Number(f.amount).toFixed(2)} ({f.payment_status})</span>
                </div>
                <p className="text-slate-600">{f.description}</p>
                {f.candidate_lessons?.length > 0 && (
                  <p className="mt-1 text-amber-700">Matching lesson candidates (admin confirmation required): {f.candidate_lessons.map((c) => `${c.learner_name} / ${c.instructor_name}`).join(', ')}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <Modal open={modalType === 'maint'} onClose={() => setModalType(null)} title="Add Vehicle Maintenance">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); mMut.mutate() }}>
          <select required value={mForm.vehicle_id} onChange={(e) => setMForm((p) => ({ ...p, vehicle_id: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select vehicle *</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.registration_number})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select value={mForm.maintenance_type} onChange={(e) => setMForm((p) => ({ ...p, maintenance_type: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              {['ROUTINE', 'PREVENTIVE', 'REPAIR', 'BREAKDOWN'].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input type="date" required value={mForm.service_date} onChange={(e) => setMForm((p) => ({ ...p, service_date: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <input type="number" min="0" step="0.01" placeholder="Cost (INR)" value={mForm.cost} onChange={(e) => setMForm((p) => ({ ...p, cost: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Service provider" value={mForm.service_provider} onChange={(e) => setMForm((p) => ({ ...p, service_provider: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <textarea rows={2} placeholder="Description" value={mForm.description} onChange={(e) => setMForm((p) => ({ ...p, description: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2"><button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Save</button></div>
        </form>
      </Modal>

      <Modal open={modalType === 'doc'} onClose={() => setModalType(null)} title="Add Vehicle Document">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); dMut.mutate() }}>
          <select required value={dForm.vehicle_id} onChange={(e) => setDForm((p) => ({ ...p, vehicle_id: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select vehicle *</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.registration_number})</option>)}
          </select>
          <select value={dForm.document_type} onChange={(e) => setDForm((p) => ({ ...p, document_type: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {['RC', 'INSURANCE', 'PUC', 'FITNESS', 'PERMIT'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <input required placeholder="Document number *" value={dForm.document_number} onChange={(e) => setDForm((p) => ({ ...p, document_number: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input type="date" value={dForm.expiry_date} onChange={(e) => setDForm((p) => ({ ...p, expiry_date: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2"><button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Save</button></div>
        </form>
      </Modal>

      <Modal open={modalType === 'exp'} onClose={() => setModalType(null)} title="Log Operating / Fuel Expense">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); eMut.mutate() }}>
          <select value={eForm.vehicle_id} onChange={(e) => setEForm((p) => ({ ...p, vehicle_id: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">General School Expense</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.registration_number})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select value={eForm.category} onChange={(e) => setEForm((p) => ({ ...p, category: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              {['FUEL', 'CLEANING', 'PARKING', 'INSURANCE', 'ADMIN', 'OTHER'].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input required type="date" value={eForm.expense_date} onChange={(e) => setEForm((p) => ({ ...p, expense_date: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <input required type="number" min="0" step="0.01" placeholder="Amount (INR) *" value={eForm.amount} onChange={(e) => setEForm((p) => ({ ...p, amount: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Notes" value={eForm.notes} onChange={(e) => setEForm((p) => ({ ...p, notes: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2"><button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Save Expense</button></div>
        </form>
      </Modal>

      <Modal open={modalType === 'fine'} onClose={() => setModalType(null)} title="Log Traffic Fine">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); fMut.mutate() }}>
          <select required value={fForm.vehicle_id} onChange={(e) => setFForm((p) => ({ ...p, vehicle_id: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select vehicle *</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.registration_number})</option>)}
          </select>
          <input required type="datetime-local" value={fForm.violation_time} onChange={(e) => setFForm((p) => ({ ...p, violation_time: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Fine Ref *" value={fForm.fine_reference} onChange={(e) => setFForm((p) => ({ ...p, fine_reference: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input required type="number" min="0" step="0.01" placeholder="Amount *" value={fForm.amount} onChange={(e) => setFForm((p) => ({ ...p, amount: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <textarea required rows={2} placeholder="Violation description *" value={fForm.description} onChange={(e) => setFForm((p) => ({ ...p, description: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2"><button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Log Fine</button></div>
        </form>
      </Modal>
    </div>
  )
}

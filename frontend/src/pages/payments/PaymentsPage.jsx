import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CreditCard,
  Download,
  FileText,
  IndianRupee,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
} from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../../components/Modal'
import { RazorpayPayButton } from '../../components/RazorpayPayButton'
import { extractApiError } from '../../services/api'
import { fetchEnrollments } from '../../services/enrollments'
import {
  createInvoice,
  downloadPdfFromApi,
  getBillingSettings,
  getEnrollmentBilling,
  listInvoices,
  listPayments,
  reconcilePayment,
  recordManualPayment,
  refundPayment,
  updateBillingSettings,
} from '../../services/final'
import { formatDateIST } from '../../utils/format'

export function PaymentsPage() {
  const qc = useQueryClient()
  const [selectedEnrId, setSelectedEnrId] = useState('')
  const [customAmount, setCustomAmount] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [manualOpen, setManualOpen] = useState(false)
  const [refundTarget, setRefundTarget] = useState(null)
  const [refundForm, setRefundForm] = useState({ amount: '', reason: '' })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsForm, setSettingsForm] = useState(null)
  const [manualForm, setManualForm] = useState({
    enrollment_id: '',
    amount: '',
    method: 'CASH',
    external_reference: '',
    notes: '',
  })

  const enrollmentsQuery = useQuery({
    queryKey: ['enrollments', { page: 1, page_size: 100 }],
    queryFn: () => fetchEnrollments({ page: 1, page_size: 100 }),
  })
  const paymentsQuery = useQuery({
    queryKey: ['payments', statusFilter],
    queryFn: () => listPayments(statusFilter ? { status: statusFilter } : {}),
  })
  const invoicesQuery = useQuery({
    queryKey: ['invoices'],
    queryFn: () => listInvoices(),
  })
  const billingSummaryQuery = useQuery({
    queryKey: ['enrollment-billing', selectedEnrId],
    queryFn: () => getEnrollmentBilling(selectedEnrId),
    enabled: Boolean(selectedEnrId),
  })
  const settingsQuery = useQuery({
    queryKey: ['billing-settings'],
    queryFn: getBillingSettings,
  })

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['payments'] })
    qc.invalidateQueries({ queryKey: ['invoices'] })
    qc.invalidateQueries({ queryKey: ['enrollment-billing'] })
    qc.invalidateQueries({ queryKey: ['enrollments'] })
    qc.invalidateQueries({ queryKey: ['analytics-overview'] })
  }

  const manualMut = useMutation({
    mutationFn: () =>
      recordManualPayment({
        ...manualForm,
        amount: Number(manualForm.amount).toFixed(2),
        external_reference: manualForm.external_reference || null,
        notes: manualForm.notes || null,
      }),
    onSuccess: () => {
      toast.success('Manual offline payment recorded.')
      setManualOpen(false)
      setManualForm({ enrollment_id: '', amount: '', method: 'CASH', external_reference: '', notes: '' })
      refreshAll()
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const invoiceMut = useMutation({
    mutationFn: (enrId) => createInvoice({ enrollment_id: enrId }),
    onSuccess: () => {
      toast.success('Invoice generated.')
      refreshAll()
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const reconcileMut = useMutation({
    mutationFn: reconcilePayment,
    onSuccess: () => {
      toast.success('Payment status refreshed from Razorpay.')
      refreshAll()
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const refundMut = useMutation({
    mutationFn: () => refundPayment(refundTarget.id, { amount: Number(refundForm.amount).toFixed(2), reason: refundForm.reason }),
    onSuccess: () => {
      toast.success('Refund processed.')
      setRefundTarget(null)
      setRefundForm({ amount: '', reason: '' })
      refreshAll()
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const saveSettingsMut = useMutation({
    mutationFn: () => updateBillingSettings(settingsForm),
    onSuccess: () => {
      toast.success('Billing & GST settings updated.')
      setSettingsOpen(false)
      qc.invalidateQueries({ queryKey: ['billing-settings'] })
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const payments = paymentsQuery.data || []
  const invoices = invoicesQuery.data || []
  const testTotal = payments.filter((p) => p.is_test_mode && ['CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status)).reduce((s, p) => s + Number(p.amount), 0)
  const manualTotal = payments.filter((p) => !p.is_test_mode && ['CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status)).reduce((s, p) => s + Number(p.amount), 0)
  const billedTotal = invoices.reduce((s, i) => s + Number(i.total_amount), 0)
  const summary = billingSummaryQuery.data

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Payments &amp; Billing</h2>
          <p className="text-sm text-slate-500">
            Razorpay Test Mode checkout, offline payments, GST-configurable invoices, PDF receipts, and refunds. Test collections are separated from real/manual collections.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setSettingsForm({ ...(settingsQuery.data || {}) }); setSettingsOpen(true) }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Settings className="h-4 w-4" /> GST Settings
          </button>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Record Manual Payment
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Invoiced', val: `₹${billedTotal.toFixed(2)}`, sub: `${invoices.length} invoice(s)`, icon: FileText, tone: 'bg-blue-50 text-blue-600' },
          { label: 'Manual / Offline Collected', val: `₹${manualTotal.toFixed(2)}`, sub: 'Cash / UPI / Card / Bank', icon: IndianRupee, tone: 'bg-emerald-50 text-emerald-600' },
          { label: 'Razorpay TEST Collections', val: `₹${testTotal.toFixed(2)}`, sub: 'Sandbox — not real money', icon: CreditCard, tone: 'bg-amber-50 text-amber-700' },
          { label: 'Payment Transactions', val: payments.length, sub: 'Captured, pending & refunded', icon: RefreshCw, tone: 'bg-indigo-50 text-indigo-600' },
        ].map((c) => {
          const Icon = c.icon
          return (
            <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">{c.label}</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">{c.val}</p>
                </div>
                <span className={`rounded-lg p-2 ${c.tone}`}><Icon className="h-5 w-5" /></span>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">{c.sub}</p>
            </div>
          )
        })}
      </div>

      {/* Interactive Enrollment Installment & Razorpay Checkout */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Collect Installment / Generate Invoice</h3>
            <p className="text-xs text-slate-500">Select an enrollment to pay half at joining, remaining balance, or custom amount via Razorpay Test Mode.</p>
          </div>
          <select
            value={selectedEnrId}
            onChange={(e) => { setSelectedEnrId(e.target.value); setCustomAmount('') }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Select enrollment...</option>
            {(enrollmentsQuery.data?.items || []).map((e) => (
              <option key={e.id} value={e.id}>{e.learner_name} — {e.course_name} (₹{Number(e.agreed_price).toFixed(0)})</option>
            ))}
          </select>
        </div>

        {summary && (
          <div className="mt-4 space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
              <div><p className="text-slate-500">Agreed Fee</p><p className="text-base font-semibold">₹{Number(summary.agreed_course_fee).toFixed(2)}</p></div>
              <div><p className="text-slate-500">Total Payable</p><p className="text-base font-semibold">₹{Number(summary.total_payable).toFixed(2)}</p></div>
              <div><p className="text-slate-500">Net Paid</p><p className="text-base font-semibold text-emerald-700">₹{Number(summary.net_paid).toFixed(2)}</p></div>
              <div><p className="text-slate-500">Outstanding</p><p className="text-base font-semibold text-rose-700">₹{Number(summary.outstanding_balance).toFixed(2)}</p></div>
              <div><p className="text-slate-500">Status</p><p className="text-sm font-semibold text-blue-700">{summary.payment_status}</p></div>
            </div>
            {Number(summary.government_fees_separate) > 0 && (
              <p className="text-[11px] text-slate-500">
                Government/RTO fees recorded separately (excluded from school revenue): <b>₹{Number(summary.government_fees_separate).toFixed(2)}</b>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={invoiceMut.isPending}
                onClick={() => invoiceMut.mutate(summary.enrollment_id)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                + Generate Course Invoice
              </button>
              {Number(summary.outstanding_balance) > 0 && (
                <>
                  <RazorpayPayButton
                    enrollmentId={summary.enrollment_id}
                    amount={Math.min(Number(summary.half_installment_suggested), Number(summary.outstanding_balance))}
                    installmentLabel="First Installment (50%)"
                    label={`Pay 50% (₹${Math.min(Number(summary.half_installment_suggested), Number(summary.outstanding_balance)).toFixed(0)})`}
                    onSuccess={refreshAll}
                  />
                  <RazorpayPayButton
                    enrollmentId={summary.enrollment_id}
                    amount={summary.outstanding_balance}
                    installmentLabel="Full Remaining Balance"
                    label={`Pay Full Balance (₹${Number(summary.outstanding_balance).toFixed(0)})`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                    onSuccess={refreshAll}
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      placeholder="Custom ₹"
                      value={customAmount}
                      onChange={(e) => setCustomAmount(e.target.value)}
                      className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    />
                    <RazorpayPayButton
                      enrollmentId={summary.enrollment_id}
                      amount={customAmount}
                      installmentLabel="Custom Payment"
                      label="Pay Custom"
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100"
                      onSuccess={() => { setCustomAmount(''); refreshAll() }}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Invoices */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Invoices ({invoices.length})</h3>
        </div>
        {invoices.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">No invoices generated yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Learner</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">GST</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 font-mono font-medium">{inv.invoice_number}</td>
                    <td className="px-4 py-3">{inv.learner_name}</td>
                    <td className="px-4 py-3">{inv.course_name}</td>
                    <td className="px-4 py-3 font-semibold">₹{Number(inv.total_amount).toFixed(2)}</td>
                    <td className="px-4 py-3">₹{Number(inv.gst_amount).toFixed(2)} ({Number(inv.gst_rate)}%)</td>
                    <td className="px-4 py-3"><span className="rounded bg-slate-100 px-2 py-0.5 font-medium">{inv.status}</span></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => downloadPdfFromApi(`/invoices/${inv.id}/pdf`, `${inv.invoice_number}.pdf`).catch((e) => toast.error(extractApiError(e)))}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 font-medium hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Payment History */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Payment History ({payments.length})</h3>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs">
            <option value="">All Statuses</option>
            {['CAPTURED', 'AUTHORIZED', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        {paymentsQuery.isLoading ? (
          <div className="flex items-center justify-center py-10 text-xs text-slate-500"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading...</div>
        ) : payments.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">No payments recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Learner</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Method / Source</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono">{p.payment_ref}</td>
                    <td className="px-4 py-3">{p.learner_name}</td>
                    <td className="px-4 py-3 font-semibold">₹{Number(p.amount).toFixed(2)}</td>
                    <td className="px-4 py-3">
                      {p.method}
                      {p.is_test_mode && <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">TEST</span>}
                    </td>
                    <td className="px-4 py-3">{p.status}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateIST(p.payment_date)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {p.receipt && (
                          <button
                            type="button"
                            onClick={() => downloadPdfFromApi(`/receipts/${p.receipt.id}/pdf`, `${p.receipt.receipt_number}.pdf`).catch((e) => toast.error(extractApiError(e)))}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"
                          >
                            <Download className="h-3 w-3" /> Receipt
                          </button>
                        )}
                        {p.razorpay_payment_id && p.status === 'AUTHORIZED' && (
                          <button type="button" onClick={() => reconcileMut.mutate(p.id)} className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-blue-700">
                            Refresh
                          </button>
                        )}
                        {['CAPTURED', 'PARTIALLY_REFUNDED'].includes(p.status) && (
                          <button
                            type="button"
                            onClick={() => { setRefundTarget(p); setRefundForm({ amount: String(p.amount), reason: '' }) }}
                            className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-red-700"
                          >
                            <RotateCcw className="h-3 w-3" /> Refund
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Manual Payment Modal */}
      <Modal open={manualOpen} onClose={() => setManualOpen(false)} title="Record Manual Offline Payment" description="Recorded as manual collection (not gateway-verified).">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); manualMut.mutate() }}>
          <select required value={manualForm.enrollment_id} onChange={(e) => setManualForm((p) => ({ ...p, enrollment_id: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select enrollment *</option>
            {(enrollmentsQuery.data?.items || []).map((e) => (
              <option key={e.id} value={e.id}>{e.learner_name} — {e.course_name}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input required type="number" min="1" step="0.01" placeholder="Amount (INR) *" value={manualForm.amount} onChange={(e) => setManualForm((p) => ({ ...p, amount: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select value={manualForm.method} onChange={(e) => setManualForm((p) => ({ ...p, method: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="CASH">CASH</option>
              <option value="UPI">UPI (Offline)</option>
              <option value="CARD">CARD (POS)</option>
              <option value="BANK_TRANSFER">BANK TRANSFER</option>
            </select>
          </div>
          <input placeholder="External Reference (optional)" value={manualForm.external_reference} onChange={(e) => setManualForm((p) => ({ ...p, external_reference: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Notes" value={manualForm.notes} onChange={(e) => setManualForm((p) => ({ ...p, notes: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setManualOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={manualMut.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Save Payment</button>
          </div>
        </form>
      </Modal>

      {/* Refund Modal */}
      <Modal open={Boolean(refundTarget)} onClose={() => setRefundTarget(null)} title="Issue Refund">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); refundMut.mutate() }}>
          <p className="text-xs text-slate-600">Original payment: <b>₹{Number(refundTarget?.amount || 0).toFixed(2)}</b> ({refundTarget?.method})</p>
          <input required type="number" step="0.01" min="1" value={refundForm.amount} onChange={(e) => setRefundForm((p) => ({ ...p, amount: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <textarea required rows={2} placeholder="Reason for refund *" value={refundForm.reason} onChange={(e) => setRefundForm((p) => ({ ...p, reason: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRefundTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={refundMut.isPending} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white">Confirm Refund</button>
          </div>
        </form>
      </Modal>

      {/* Billing Settings Modal */}
      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Billing & GST Settings">
        {settingsForm && (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); saveSettingsMut.mutate() }}>
            <input value={settingsForm.business_name || ''} onChange={(e) => setSettingsForm((p) => ({ ...p, business_name: e.target.value }))} placeholder="Business Name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input value={settingsForm.business_address || ''} onChange={(e) => setSettingsForm((p) => ({ ...p, business_address: e.target.value }))} placeholder="Address" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input value={settingsForm.gstin_placeholder || ''} onChange={(e) => setSettingsForm((p) => ({ ...p, gstin_placeholder: e.target.value }))} placeholder="GSTIN Placeholder" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-slate-600">Default GST %</label><input type="number" step="0.01" min="0" max="100" value={settingsForm.default_gst_rate ?? 0} onChange={(e) => setSettingsForm((p) => ({ ...p, default_gst_rate: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></div>
              <div><label className="text-xs text-slate-600">Tax Mode</label><select value={settingsForm.tax_mode || 'EXCLUSIVE'} onChange={(e) => setSettingsForm((p) => ({ ...p, tax_mode: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="EXCLUSIVE">EXCLUSIVE</option><option value="INCLUSIVE">INCLUSIVE</option></select></div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSettingsOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" disabled={saveSettingsMut.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Save Settings</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Download, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { downloadReportCsv, getAnalyticsOverview } from '../../services/final'

const COLORS = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4']

export function AnalyticsPage() {
  const today = new Date().toISOString().slice(0, 10)
  const thirtyAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  const [dateFrom, setDateFrom] = useState(thirtyAgo)
  const [dateTo, setDateTo] = useState(today)
  const [includeTest, setIncludeTest] = useState(true)

  const query = useQuery({
    queryKey: ['analytics-overview', dateFrom, dateTo, includeTest],
    queryFn: () => getAnalyticsOverview({ date_from: dateFrom, date_to: dateTo, include_test_mode: includeTest }),
  })

  const d = query.data

  const handleExport = async (type) => {
    try {
      await downloadReportCsv(type)
      toast.success(`Exported ${type} CSV report.`)
    } catch {
      toast.error('Failed to export CSV.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Reports &amp; Analytics</h2>
          <p className="text-sm text-slate-500">
            Live SQL-aggregated metrics from PostgreSQL. Government pass-through fees are excluded from school revenue.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
          <span>to</span>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5" />
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-medium text-amber-800">
            <input type="checkbox" checked={includeTest} onChange={(e) => setIncludeTest(e.target.checked)} />
            Include Razorpay TEST data
          </label>
        </div>
      </div>

      {/* CSV Exports */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
        <span className="mr-2 text-xs font-semibold text-slate-600 uppercase">CSV Exports:</span>
        {['payments', 'enrollments', 'lessons', 'expenses', 'payroll'].map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => handleExport(type)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> {type.charAt(0).toUpperCase() + type.slice(1)}
          </button>
        ))}
      </div>

      {query.isLoading || !d ? (
        <div className="flex items-center justify-center py-20 text-sm text-slate-500"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading analytics...</div>
      ) : (
        <>
          {/* KPI strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Manual / Real Collected', val: `₹${d.financial.manual_collected.toFixed(2)}`, sub: `Test sandbox: ₹${d.financial.test_mode_collected.toFixed(2)}` },
              { label: 'Outstanding Balance', val: `₹${d.financial.outstanding_balance.toFixed(2)}`, sub: `Enrolled value: ₹${d.financial.enrolled_value.toFixed(2)}` },
              { label: 'Enquiry Conversion', val: `${d.enquiries.conversion_rate}%`, sub: `${d.enquiries.converted} / ${d.enquiries.total} cohort` },
              { label: 'First-Attempt RTO Pass', val: `${d.licences.first_attempt_pass_rate}%`, sub: `${d.licences.first_attempt_passed}P / ${d.licences.first_attempt_failed}F` },
              { label: 'Operating Expenses', val: `₹${d.financial.operating_expenses.toFixed(2)}`, sub: `Paid payroll: ₹${d.financial.paid_payroll.toFixed(2)}` },
              { label: 'Govt Fees (Excluded)', val: `₹${d.financial.government_fees_separate.toFixed(2)}`, sub: 'Pass-through RTO fees' },
              { label: 'Lesson Completion Rate', val: `${d.lessons.completion_rate}%`, sub: `${d.lessons.completed} / ${d.lessons.total} lessons` },
              { label: 'Theory Practice Pass', val: `${d.training.theory_passed} / ${d.training.theory_attempts}`, sub: 'Internal practice tests' },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">{k.label}</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">{k.val}</p>
                <p className="mt-1 text-[11px] text-slate-400">{k.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Revenue by course */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Enrolled Value by Course</h3>
              {d.revenue_by_course.length === 0 ? <p className="py-12 text-center text-xs text-slate-400">No course data yet.</p> : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.revenue_by_course}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="course" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
                      <Bar dataKey="revenue" fill="#2563eb" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Daily revenue trend */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Payment Collection Trend {includeTest ? '(Includes TEST)' : '(Real/Manual Only)'}</h3>
              {d.revenue_trends.length === 0 ? <p className="py-12 text-center text-xs text-slate-400">No captured payments in this date range yet.</p> : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={d.revenue_trends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
                      <Line type="monotone" dataKey="amount" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Enquiry sources */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Enquiry Sources</h3>
              {d.enquiries.by_source.length === 0 ? <p className="py-12 text-center text-xs text-slate-400">No enquiries yet.</p> : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={d.enquiries.by_source} dataKey="count" nameKey="source" cx="50%" cy="50%" innerRadius={50} outerRadius={85} label>
                        {d.enquiries.by_source.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Instructor lessons */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Instructor Activity (Completed vs Scheduled)</h3>
              {d.instructors.length === 0 ? <p className="py-12 text-center text-xs text-slate-400">No instructors yet.</p> : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.instructors.slice(0, 8)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="instructor" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="completed_lessons" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="scheduled_lessons" name="Scheduled" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          <p className="text-[11px] text-slate-400">
            Note: Operating surplus (₹{d.financial.net_cash_surplus_demo.toFixed(2)}) reflects cash-flow collections minus refunds, operating expenses, and paid payroll — not formal accrued accounting profit.
          </p>
        </>
      )}
    </div>
  )
}

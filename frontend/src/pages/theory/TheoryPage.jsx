import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  Loader2,
  Plus,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../../components/Modal'
import { RoadSignSvg } from '../../components/RoadSignSvg'
import { extractApiError } from '../../services/api'
import { fetchLearners } from '../../services/learners'
import {
  createMockTest,
  createTheoryQuestion,
  getTheoryAttemptResults,
  listAllTheoryAttempts,
  listMockTests,
  listTheoryQuestions,
  updateTheoryQuestion,
} from '../../services/theory'
import { formatDateTimeIST, formatLabel } from '../../utils/format'

const CATEGORIES = [
  'ROAD_SIGNS',
  'TRAFFIC_SIGNALS',
  'TRAFFIC_RULES',
  'ROAD_MARKINGS',
  'SAFE_DRIVING',
  'PARKING_RULES',
  'EMERGENCY_SITUATIONS',
  'TWO_WHEELER_SAFETY',
  'CAR_DRIVING_SAFETY',
]

const SIGN_KEYS = [
  '',
  'stop',
  'give_way',
  'no_entry',
  'no_horn',
  'turn_right',
  'straight_only',
  'no_uturn',
  'speed_40',
  'amber_light',
]

const optionLabel = (opt) => opt?.option_text || opt?.text || ''

export function TheoryPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('history') // history | bank | tests

  // Question bank filters & modal
  const [catFilter, setCatFilter] = useState('')
  const [vehFilter, setVehFilter] = useState('')
  const [qModalOpen, setQModalOpen] = useState(false)
  const [editingQ, setEditingQ] = useState(null)
  const [qForm, setQForm] = useState({
    question_text: '',
    category: 'ROAD_SIGNS',
    vehicle_applicability: 'BOTH',
    difficulty: 'EASY',
    explanation: '',
    sign_svg_key: '',
    options: [
      { option_text: '', is_correct: true },
      { option_text: '', is_correct: false },
      { option_text: '', is_correct: false },
      { option_text: '', is_correct: false },
    ],
  })

  // Test config modal
  const [tModalOpen, setTModalOpen] = useState(false)
  const [tForm, setTForm] = useState({
    code: '',
    name: '',
    description: '',
    vehicle_applicability: 'BOTH',
    question_count: 15,
    duration_minutes: 15,
    pass_percentage: 60,
  })

  // History filter & result review
  const [historyLearnerId, setHistoryLearnerId] = useState('')
  const [reviewResult, setReviewResult] = useState(null)
  const [reviewLearnerName, setReviewLearnerName] = useState('')
  const [loadingReviewId, setLoadingReviewId] = useState(null)

  const learnersQuery = useQuery({
    queryKey: ['learners', { page: 1, page_size: 100 }],
    queryFn: () => fetchLearners({ page: 1, page_size: 100 }),
  })

  const testsQuery = useQuery({
    queryKey: ['theory-tests'],
    queryFn: () => listMockTests(true),
  })

  const questionsQuery = useQuery({
    queryKey: ['theory-questions', catFilter, vehFilter],
    queryFn: () =>
      listTheoryQuestions({
        category: catFilter,
        vehicle_applicability: vehFilter,
        include_inactive: true,
      }),
    enabled: tab === 'bank',
  })

  const historyQuery = useQuery({
    queryKey: ['theory-attempts-all', historyLearnerId],
    queryFn: () =>
      listAllTheoryAttempts(historyLearnerId ? { learner_id: historyLearnerId } : {}),
    enabled: tab === 'history',
  })

  const openCreateQuestion = () => {
    setEditingQ(null)
    setQForm({
      question_text: '',
      category: 'ROAD_SIGNS',
      vehicle_applicability: 'BOTH',
      difficulty: 'EASY',
      explanation: '',
      sign_svg_key: '',
      options: [
        { option_text: '', is_correct: true },
        { option_text: '', is_correct: false },
        { option_text: '', is_correct: false },
        { option_text: '', is_correct: false },
      ],
    })
    setQModalOpen(true)
  }

  const openEditQuestion = (q) => {
    setEditingQ(q)
    setQForm({
      question_text: q.question_text,
      category: q.category,
      vehicle_applicability: q.vehicle_applicability,
      difficulty: q.difficulty,
      explanation: q.explanation,
      sign_svg_key: q.sign_svg_key || '',
      options: q.options.map((o) => ({ option_text: optionLabel(o), is_correct: o.is_correct })),
    })
    setQModalOpen(true)
  }

  const saveQMutation = useMutation({
    mutationFn: () => {
      const payload = {
        ...qForm,
        sign_svg_key: qForm.sign_svg_key || null,
        options: qForm.options.filter((o) => o.option_text.trim() !== ''),
      }
      if (editingQ) return updateTheoryQuestion(editingQ.id, payload)
      return createTheoryQuestion(payload)
    },
    onSuccess: () => {
      toast.success(editingQ ? 'Question updated.' : 'Question added to bank.')
      setQModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['theory-questions'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to save question.')),
  })

  const toggleQMutation = useMutation({
    mutationFn: (q) => updateTheoryQuestion(q.id, { is_active: !q.is_active }),
    onSuccess: () => {
      toast.success('Question status updated.')
      queryClient.invalidateQueries({ queryKey: ['theory-questions'] })
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const createTestMutation = useMutation({
    mutationFn: () =>
      createMockTest({
        ...tForm,
        question_count: Number(tForm.question_count),
        duration_minutes: Number(tForm.duration_minutes),
        pass_percentage: Number(tForm.pass_percentage),
      }),
    onSuccess: () => {
      toast.success('Practice test configuration created.')
      setTModalOpen(false)
      setTForm({
        code: '',
        name: '',
        description: '',
        vehicle_applicability: 'BOTH',
        question_count: 15,
        duration_minutes: 15,
        pass_percentage: 60,
      })
      queryClient.invalidateQueries({ queryKey: ['theory-tests'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to create test config.')),
  })

  const viewHistoricalResult = async (attempt) => {
    setLoadingReviewId(attempt.id)
    try {
      const res = await getTheoryAttemptResults(attempt.id)
      setReviewLearnerName(attempt.learner_name || '')
      setReviewResult(res)
    } catch (err) {
      toast.error(extractApiError(err, 'Results are not available until the learner submits.'))
    } finally {
      setLoadingReviewId(null)
    }
  }

  const attempts = historyQuery.data || []

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Theory &amp; Mock Tests</h2>
          <p className="text-sm text-slate-500">
            Manage practice questions, test configurations, and review learner results. Only learners can take mock tests inside their learner portal.
          </p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          {[
            ['history', 'Results & History'],
            ['bank', 'Question Bank'],
            ['tests', 'Test Configs'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key)
                if (key !== 'history') setReviewResult(null)
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === key
                  ? 'bg-[#0A0E17] text-[#F59E0B] shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* RESULTS & HISTORY TAB (Admin read-only review) */}
      {tab === 'history' && !reviewResult && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/70 bg-amber-50/60 px-4 py-3 text-xs text-amber-950">
            <span className="inline-flex items-center gap-2 font-medium">
              <ShieldCheck className="h-4 w-4 text-amber-600" />
              Admin view is read-only for attempts. Learners start and submit timed mock tests from their own portal.
            </span>
            <select
              value={historyLearnerId}
              onChange={(e) => setHistoryLearnerId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="">All Learners</option>
              {(learnersQuery.data?.items || []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.full_name}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {historyQuery.isLoading ? (
              <div className="flex items-center justify-center py-12 text-sm text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading learner attempts...
              </div>
            ) : attempts.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">
                No mock test attempts recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Learner</th>
                      <th className="px-4 py-3">Mock Test</th>
                      <th className="px-4 py-3">Started</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Score</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attempts.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {a.learner_name || 'Learner'}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{a.test_name}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {formatDateTimeIST(a.started_at)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              a.status === 'IN_PROGRESS'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {formatLabel(a.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {a.score_percentage != null ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                a.passed
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-red-200 bg-red-50 text-red-700'
                              }`}
                            >
                              {a.passed ? 'PASS' : 'NEEDS PRACTICE'} · {Number(a.score_percentage).toFixed(0)}% ({a.correct_count}/{a.total_questions})
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Pending submission</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {a.status !== 'IN_PROGRESS' ? (
                            <button
                              type="button"
                              disabled={loadingReviewId === a.id}
                              onClick={() => viewHistoricalResult(a)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-amber-400 hover:bg-amber-50 disabled:opacity-50"
                            >
                              {loadingReviewId === a.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                              View Review
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">In progress</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* RESULT REVIEW PANEL */}
      {tab === 'history' && reviewResult && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <button
                type="button"
                onClick={() => setReviewResult(null)}
                className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Results &amp; History
              </button>
              <h3 className="font-display text-lg font-bold text-slate-900">
                {reviewResult.test_name}
                {reviewLearnerName ? ` — ${reviewLearnerName}` : ''}
              </h3>
              <p className="text-xs text-slate-500">
                Internal practice result · Submitted {formatDateTimeIST(reviewResult.submitted_at || reviewResult.started_at)} · Pass threshold {Number(reviewResult.pass_percentage)}%
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
                reviewResult.passed
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {reviewResult.passed ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
              {reviewResult.passed ? 'PASSED' : 'NEEDS PRACTICE'} · {Number(reviewResult.score_percentage).toFixed(0)}%
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="font-display text-2xl font-bold text-emerald-700">{reviewResult.correct_count}</p>
              <p className="text-xs text-emerald-800">Correct</p>
            </div>
            <div className="rounded-xl bg-red-50 p-3">
              <p className="font-display text-2xl font-bold text-red-700">{reviewResult.incorrect_count}</p>
              <p className="text-xs text-red-800">Incorrect</p>
            </div>
            <div className="rounded-xl bg-slate-100 p-3">
              <p className="font-display text-2xl font-bold text-slate-700">{reviewResult.unanswered_count}</p>
              <p className="text-xs text-slate-600">Unanswered</p>
            </div>
          </div>

          <div className="space-y-3">
            {reviewResult.questions.map((q) => {
              const selectedOpt = q.options.find((o) => o.id === q.selected_option_id)
              const correctOpt = q.options.find((o) => o.id === q.correct_option_id)
              return (
                <div
                  key={q.id}
                  className={`rounded-xl border p-4 text-xs ${
                    q.is_correct ? 'border-emerald-200 bg-emerald-50/40' : 'border-red-200 bg-red-50/30'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {q.sign_svg_key && <RoadSignSvg signKey={q.sign_svg_key} className="h-12 w-12 shrink-0" />}
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {q.question_order}. {q.question_text}
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {q.options.map((opt) => {
                          const isSelected = opt.id === q.selected_option_id
                          const isRight = opt.id === q.correct_option_id
                          return (
                            <div
                              key={opt.id}
                              className={`rounded-lg border px-2.5 py-1.5 ${
                                isRight
                                  ? 'border-emerald-400 bg-emerald-100/70 font-semibold text-emerald-900'
                                  : isSelected
                                    ? 'border-red-300 bg-red-100/70 font-medium text-red-900'
                                    : 'border-slate-200 bg-white/80 text-slate-600'
                              }`}
                            >
                              {optionLabel(opt)}
                              {isRight && <span className="ml-1.5 text-[10px] font-bold uppercase text-emerald-700">(Correct)</span>}
                              {isSelected && !isRight && <span className="ml-1.5 text-[10px] font-bold uppercase text-red-700">(Learner)</span>}
                            </div>
                          )
                        })}
                      </div>
                      <p className="mt-2 text-slate-700">
                        Learner answer: <b>{optionLabel(selectedOpt) || 'Unanswered'}</b> · Correct: <b className="text-emerald-700">{optionLabel(correctOpt)}</b>
                      </p>
                      <p className="mt-1.5 rounded-lg bg-white/90 p-2.5 text-slate-700">
                        <b>Explanation:</b> {q.explanation}
                      </p>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* QUESTION BANK TAB */}
      {tab === 'bank' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap gap-2">
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{formatLabel(c)}</option>
                ))}
              </select>
              <select
                value={vehFilter}
                onChange={(e) => setVehFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="">All Vehicles</option>
                <option value="BOTH">Both</option>
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
              </select>
            </div>
            <button
              type="button"
              onClick={openCreateQuestion}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A0E17] px-3.5 py-2 text-sm font-semibold text-[#F59E0B] hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" /> Add Question
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            {questionsQuery.isLoading ? (
              <div className="flex items-center justify-center py-12 text-sm text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading question bank...
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {(questionsQuery.data || []).map((q) => (
                  <div key={q.id} className={`flex flex-wrap items-start justify-between gap-3 p-4 ${!q.is_active ? 'opacity-60' : ''}`}>
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      {q.sign_svg_key && <RoadSignSvg signKey={q.sign_svg_key} className="h-12 w-12 shrink-0" />}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">{q.question_text}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatLabel(q.category)} · {q.vehicle_applicability} · {q.difficulty} · {q.options.length} options
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditQuestion(q)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleQMutation.mutate(q)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {q.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TEST CONFIGS TAB */}
      {tab === 'tests' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setTModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A0E17] px-3.5 py-2 text-sm font-semibold text-[#F59E0B] hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" /> New Mock Test Config
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(testsQuery.data || []).map((t) => (
              <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-mono text-[11px] font-semibold text-amber-600">{t.code}</p>
                    <h4 className="font-display text-base font-bold text-slate-900">{t.name}</h4>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    {t.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                {t.description && <p className="mt-1 text-xs text-slate-500">{t.description}</p>}
                <div className="mt-3 flex flex-wrap gap-3 text-xs font-medium text-slate-700">
                  <span>{t.question_count} questions</span>
                  <span>· {t.duration_minutes} minutes</span>
                  <span>· {Number(t.pass_percentage)}% practice pass</span>
                  <span>· {t.vehicle_applicability}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Question Modal */}
      <Modal
        open={qModalOpen}
        onClose={() => setQModalOpen(false)}
        title={editingQ ? 'Edit Theory Question' : 'Add Theory Question'}
        size="lg"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            saveQMutation.mutate()
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Question Text *</label>
            <textarea
              required
              rows={2}
              value={qForm.question_text}
              onChange={(e) => setQForm((p) => ({ ...p, question_text: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <select value={qForm.category} onChange={(e) => setQForm((p) => ({ ...p, category: e.target.value }))} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
              {CATEGORIES.map((c) => <option key={c} value={c}>{formatLabel(c)}</option>)}
            </select>
            <select value={qForm.vehicle_applicability} onChange={(e) => setQForm((p) => ({ ...p, vehicle_applicability: e.target.value }))} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
              <option value="BOTH">Both</option>
              <option value="CAR">Car</option>
              <option value="SCOOTER">Scooter</option>
            </select>
            <select value={qForm.difficulty} onChange={(e) => setQForm((p) => ({ ...p, difficulty: e.target.value }))} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>
            <select value={qForm.sign_svg_key} onChange={(e) => setQForm((p) => ({ ...p, sign_svg_key: e.target.value }))} className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
              {SIGN_KEYS.map((k) => <option key={k || 'none'} value={k}>{k ? formatLabel(k) : 'No sign SVG'}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">Options (select exactly one correct answer)</label>
            {qForm.options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correct_option"
                  checked={opt.is_correct}
                  onChange={() =>
                    setQForm((p) => ({
                      ...p,
                      options: p.options.map((o, i) => ({ ...o, is_correct: i === idx })),
                    }))
                  }
                />
                <input
                  type="text"
                  required={idx < 2}
                  value={opt.option_text}
                  placeholder={`Option ${idx + 1}`}
                  onChange={(e) =>
                    setQForm((p) => ({
                      ...p,
                      options: p.options.map((o, i) => (i === idx ? { ...o, option_text: e.target.value } : o)),
                    }))
                  }
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            ))}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Explanation *</label>
            <textarea
              required
              rows={2}
              value={qForm.explanation}
              onChange={(e) => setQForm((p) => ({ ...p, explanation: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setQModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={saveQMutation.isPending} className="rounded-lg bg-[#0A0E17] px-4 py-2 text-sm font-semibold text-[#F59E0B] hover:bg-slate-800">
              {saveQMutation.isPending ? 'Saving...' : 'Save Question'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Mock Test Config Modal */}
      <Modal open={tModalOpen} onClose={() => setTModalOpen(false)} title="Create Mock Test Configuration">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            createTestMutation.mutate()
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Code *</label>
              <input required value={tForm.code} onChange={(e) => setTForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))} placeholder="CAR_PRACTICE_20" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Vehicle</label>
              <select value={tForm.vehicle_applicability} onChange={(e) => setTForm((p) => ({ ...p, vehicle_applicability: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="BOTH">Both</option>
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Name *</label>
            <input required value={tForm.name} onChange={(e) => setTForm((p) => ({ ...p, name: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Questions</label>
              <input type="number" min={1} max={100} value={tForm.question_count} onChange={(e) => setTForm((p) => ({ ...p, question_count: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Minutes</label>
              <input type="number" min={1} max={180} value={tForm.duration_minutes} onChange={(e) => setTForm((p) => ({ ...p, duration_minutes: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Pass %</label>
              <input type="number" min={1} max={100} value={tForm.pass_percentage} onChange={(e) => setTForm((p) => ({ ...p, pass_percentage: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={createTestMutation.isPending} className="rounded-lg bg-[#0A0E17] px-4 py-2 text-sm font-semibold text-[#F59E0B] hover:bg-slate-800">
              Create Test
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

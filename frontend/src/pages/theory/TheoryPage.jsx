import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  Plus,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../../components/Modal'
import { RoadSignSvg } from '../../components/RoadSignSvg'
import { extractApiError } from '../../services/api'
import { fetchEnrollments } from '../../services/enrollments'
import { fetchLearners } from '../../services/learners'
import {
  createMockTest,
  createTheoryQuestion,
  getTheoryAttemptResults,
  listLearnerTheoryAttempts,
  listMockTests,
  listTheoryQuestions,
  saveTheoryAnswers,
  startTheoryAttempt,
  submitTheoryAttempt,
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

export function TheoryPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('practice') // practice | bank | tests | history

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

  // Practice test runner
  const [selectedLearnerId, setSelectedLearnerId] = useState('')
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState('')
  const [selectedTestId, setSelectedTestId] = useState('')
  const [activeAttempt, setActiveAttempt] = useState(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [localAnswers, setLocalAnswers] = useState({})
  const [remainingSec, setRemainingSec] = useState(0)
  const [resultData, setResultData] = useState(null)

  const [historyLearnerId, setHistoryLearnerId] = useState('')

  const learnersQuery = useQuery({
    queryKey: ['learners', { page: 1, page_size: 100 }],
    queryFn: () => fetchLearners({ page: 1, page_size: 100 }),
  })

  const enrollmentsQuery = useQuery({
    queryKey: ['enrollments', { learner_id: selectedLearnerId, page: 1, page_size: 50 }],
    queryFn: () => fetchEnrollments({ learner_id: selectedLearnerId, page: 1, page_size: 50 }),
    enabled: Boolean(selectedLearnerId),
  })

  const testsQuery = useQuery({
    queryKey: ['theory-tests'],
    queryFn: () => listMockTests(true),
  })

  const questionsQuery = useQuery({
    queryKey: ['theory-questions', catFilter, vehFilter],
    queryFn: () => listTheoryQuestions({ category: catFilter, vehicle_applicability: vehFilter, include_inactive: true }),
    enabled: tab === 'bank',
  })

  const historyQuery = useQuery({
    queryKey: ['learner-theory-attempts', historyLearnerId],
    queryFn: () => listLearnerTheoryAttempts(historyLearnerId),
    enabled: Boolean(historyLearnerId && tab === 'history'),
  })

  // Countdown timer for active exam
  useEffect(() => {
    if (!activeAttempt || resultData) return
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((new Date(activeAttempt.expires_at).getTime() - Date.now()) / 1000))
      setRemainingSec(diff)
    }
    updateTimer()
    const id = setInterval(updateTimer, 1000)
    return () => clearInterval(id)
  }, [activeAttempt, resultData])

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
      options: q.options.map((o) => ({ option_text: o.option_text, is_correct: o.is_correct })),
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
      setTForm({ code: '', name: '', description: '', vehicle_applicability: 'BOTH', question_count: 15, duration_minutes: 15, pass_percentage: 60 })
      queryClient.invalidateQueries({ queryKey: ['theory-tests'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to create test config.')),
  })

  const startMutation = useMutation({
    mutationFn: () =>
      startTheoryAttempt({
        mock_test_id: selectedTestId,
        learner_id: selectedLearnerId,
        enrollment_id: selectedEnrollmentId || null,
      }),
    onSuccess: (attempt) => {
      setActiveAttempt(attempt)
      setResultData(null)
      setCurrentIndex(0)
      const map = {}
      for (const q of attempt.questions) {
        if (q.selected_option_id) map[q.id] = q.selected_option_id
      }
      setLocalAnswers(map)
      toast.success('Practice test started!')
    },
    onError: (err) => toast.error(extractApiError(err, 'Could not start mock test.')),
  })

  const submitMutation = useMutation({
    mutationFn: async () => {
      const answerList = Object.entries(localAnswers).map(([attempt_question_id, selected_option_id]) => ({
        attempt_question_id,
        selected_option_id,
      }))
      if (answerList.length > 0) {
        await saveTheoryAnswers(activeAttempt.id, answerList)
      }
      return submitTheoryAttempt(activeAttempt.id)
    },
    onSuccess: (res) => {
      setResultData(res)
      toast.success(`Submitted! Score: ${Number(res.score_percentage).toFixed(0)}%`)
      queryClient.invalidateQueries({ queryKey: ['learner-theory-attempts'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to submit test.')),
  })

  const handleSelectOption = async (attemptQuestionId, optionId) => {
    setLocalAnswers((prev) => ({ ...prev, [attemptQuestionId]: optionId }))
    try {
      await saveTheoryAnswers(activeAttempt.id, [
        { attempt_question_id: attemptQuestionId, selected_option_id: optionId },
      ])
    } catch {
      // Non-fatal during navigation; full set is re-synced on submit
    }
  }

  const viewHistoricalResult = async (attemptId) => {
    try {
      const res = await getTheoryAttemptResults(attemptId)
      setResultData(res)
      setActiveAttempt(null)
      setTab('practice')
    } catch (err) {
      toast.error(extractApiError(err, 'Results not available yet.'))
    }
  }

  const activeTests = useMemo(() => (testsQuery.data || []).filter((t) => t.is_active), [testsQuery.data])
  const currentQ = activeAttempt?.questions?.[currentIndex]
  const timerStr = `${String(Math.floor(remainingSec / 60)).padStart(2, '0')}:${String(remainingSec % 60).padStart(2, '0')}`

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Theory &amp; Mock Tests</h2>
          <p className="text-sm text-slate-500">
            Internal practice question bank and timed mock tests (not an official RTO examination database). Separate from practical lesson credits.
          </p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1">
          {[
            ['practice', 'Take Practice Test'],
            ['bank', 'Question Bank'],
            ['tests', 'Test Configs'],
            ['history', 'Attempt History'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === key ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* PRACTICE TAB */}
      {tab === 'practice' && (
        <div className="space-y-5">
          {!activeAttempt && !resultData && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
                <ShieldCheck className="h-5 w-5 text-blue-600" /> Start a Practice Mock Test
              </h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Learner *</label>
                  <select
                    value={selectedLearnerId}
                    onChange={(e) => { setSelectedLearnerId(e.target.value); setSelectedEnrollmentId('') }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Select learner...</option>
                    {(learnersQuery.data?.items || []).map((l) => (
                      <option key={l.id} value={l.id}>{l.full_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Enrollment (optional)</label>
                  <select
                    value={selectedEnrollmentId}
                    onChange={(e) => setSelectedEnrollmentId(e.target.value)}
                    disabled={!selectedLearnerId}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="">None / General practice</option>
                    {(enrollmentsQuery.data?.items || []).map((e) => (
                      <option key={e.id} value={e.id}>{e.course_name || e.vehicle_type}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Mock Test *</label>
                  <select
                    value={selectedTestId}
                    onChange={(e) => setSelectedTestId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Select test...</option>
                    {activeTests.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.question_count} Q · {t.duration_minutes} min · pass {Number(t.pass_percentage)}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                disabled={!selectedLearnerId || !selectedTestId || startMutation.isPending}
                onClick={() => startMutation.mutate()}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {startMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Start Practice Test
              </button>
            </div>
          )}

          {/* Active test UI */}
          {activeAttempt && !resultData && currentQ && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{activeAttempt.test_name}</h3>
                  <p className="text-xs text-slate-500">
                    Question {currentIndex + 1} of {activeAttempt.total_questions} · Answered {Object.keys(localAnswers).length}/{activeAttempt.total_questions}
                  </p>
                </div>
                <div className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${
                  remainingSec <= 60 ? 'border-red-300 bg-red-50 text-red-700' : 'border-blue-200 bg-blue-50 text-blue-700'
                }`}>
                  <Clock className="h-4 w-4" />
                  {timerStr}
                </div>
              </div>

              {/* Question navigator */}
              <div className="flex flex-wrap gap-1.5">
                {activeAttempt.questions.map((q, idx) => {
                  const answered = Boolean(localAnswers[q.id])
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`h-8 w-8 rounded-md text-xs font-semibold transition ${
                        idx === currentIndex
                          ? 'bg-blue-600 text-white ring-2 ring-blue-200'
                          : answered
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  )
                })}
              </div>

              {/* Question card */}
              <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/50 p-5">
                <div className="flex flex-col items-start gap-4 sm:flex-row">
                  {currentQ.sign_svg_key && (
                    <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-3">
                      <RoadSignSvg signKey={currentQ.sign_svg_key} className="h-20 w-20" />
                    </div>
                  )}
                  <div className="flex-1">
                    <span className="inline-block rounded bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {formatLabel(currentQ.category)}
                    </span>
                    <p className="mt-2 text-base font-medium text-slate-900">{currentQ.question_text}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  {currentQ.options.map((opt) => {
                    const selected = localAnswers[currentQ.id] === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectOption(currentQ.id, opt.id)}
                        className={`flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm transition ${
                          selected
                            ? 'border-blue-600 bg-blue-50 font-medium text-blue-900 ring-1 ring-blue-500'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${selected ? 'border-blue-600 bg-blue-600' : 'border-slate-300'}`} />
                        <span>{opt.option_text}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={currentIndex === activeAttempt.total_questions - 1}
                    onClick={() => setCurrentIndex((i) => Math.min(activeAttempt.total_questions - 1, i + 1))}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
                <button
                  type="button"
                  disabled={submitMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Submit test now? (${Object.keys(localAnswers).length}/${activeAttempt.total_questions} answered)`)) {
                      submitMutation.mutate()
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Practice Test
                </button>
              </div>
            </div>
          )}

          {/* Result summary */}
          {resultData && (
            <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{resultData.test_name} — Results</h3>
                  <p className="text-xs text-slate-500">
                    Internal practice result (pass threshold {Number(resultData.pass_percentage)}%).
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${
                    resultData.passed
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}>
                    {resultData.passed ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                    {resultData.passed ? 'PASSED' : 'NEEDS PRACTICE'} · {Number(resultData.score_percentage).toFixed(0)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => { setResultData(null); setActiveAttempt(null) }}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    New Test
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-emerald-50 p-3">
                  <p className="text-2xl font-semibold text-emerald-700">{resultData.correct_count}</p>
                  <p className="text-xs text-emerald-800">Correct</p>
                </div>
                <div className="rounded-lg bg-red-50 p-3">
                  <p className="text-2xl font-semibold text-red-700">{resultData.incorrect_count}</p>
                  <p className="text-xs text-red-800">Incorrect</p>
                </div>
                <div className="rounded-lg bg-slate-100 p-3">
                  <p className="text-2xl font-semibold text-slate-700">{resultData.unanswered_count}</p>
                  <p className="text-xs text-slate-600">Unanswered</p>
                </div>
              </div>
              <div className="space-y-3">
                {resultData.questions.map((q) => (
                  <div key={q.id} className={`rounded-lg border p-4 text-xs ${q.is_correct ? 'border-emerald-200 bg-emerald-50/40' : 'border-red-200 bg-red-50/30'}`}>
                    <div className="flex items-start gap-3">
                      {q.sign_svg_key && <RoadSignSvg signKey={q.sign_svg_key} className="h-12 w-12 shrink-0" />}
                      <div className="flex-1">
                        <p className="text-sm font-medium text-slate-900">
                          {q.question_order}. {q.question_text}
                        </p>
                        <p className="mt-1 text-slate-600">
                          Your answer:{' '}
                          <span className="font-semibold">
                            {q.options.find((o) => o.id === q.selected_option_id)?.option_text || 'Unanswered'}
                          </span>
                          {' · '}
                          Correct:{' '}
                          <span className="font-semibold text-emerald-700">
                            {q.options.find((o) => o.id === q.correct_option_id)?.option_text}
                          </span>
                        </p>
                        <p className="mt-1.5 rounded bg-white/80 p-2 text-slate-700">
                          <b>Explanation:</b> {q.explanation}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* QUESTION BANK TAB */}
      {tab === 'bank' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap gap-2">
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm">
                <option value="">All Categories</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{formatLabel(c)}</option>)}
              </select>
              <select value={vehFilter} onChange={(e) => setVehFilter(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm">
                <option value="">All Vehicles</option>
                <option value="BOTH">Both</option>
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
              </select>
            </div>
            <button
              type="button"
              onClick={openCreateQuestion}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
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
                      <button type="button" onClick={() => openEditQuestion(q)} className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                        Edit
                      </button>
                      <button type="button" onClick={() => toggleQMutation.mutate(q)} className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> New Mock Test Config
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(testsQuery.data || []).map((t) => (
              <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-mono text-[11px] font-semibold text-blue-600">{t.code}</p>
                    <h4 className="text-base font-semibold text-slate-900">{t.name}</h4>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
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

      {/* HISTORY TAB */}
      {tab === 'history' && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900">Learner Attempt History</h3>
            <select
              value={historyLearnerId}
              onChange={(e) => setHistoryLearnerId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select learner...</option>
              {(learnersQuery.data?.items || []).map((l) => (
                <option key={l.id} value={l.id}>{l.full_name}</option>
              ))}
            </select>
          </div>
          {!historyLearnerId ? (
            <p className="py-6 text-center text-sm text-slate-500">Select a learner to view mock test attempts.</p>
          ) : historyQuery.isLoading ? (
            <div className="flex items-center justify-center py-8 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading...
            </div>
          ) : (historyQuery.data || []).length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No theory attempts recorded for this learner.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {historyQuery.data.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{a.test_name}</p>
                    <p className="text-xs text-slate-500">{formatDateTimeIST(a.started_at)} · {a.status}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    {a.score_percentage != null && (
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        a.passed ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-700'
                      }`}>
                        {Number(a.score_percentage).toFixed(0)}% ({a.correct_count}/{a.total_questions})
                      </span>
                    )}
                    {a.status !== 'IN_PROGRESS' && (
                      <button
                        type="button"
                        onClick={() => viewHistoricalResult(a.id)}
                        className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                      >
                        View Review
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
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
            <button type="submit" disabled={saveQMutation.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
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
            <button type="submit" disabled={createTestMutation.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
              Create Test
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

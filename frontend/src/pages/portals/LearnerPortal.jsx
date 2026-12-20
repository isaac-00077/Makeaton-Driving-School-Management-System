import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  BookOpenCheck,
  Car,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  Loader2,
  LogOut,
  Play,
  Sparkles,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { NotificationBell } from '../../components/NotificationBell'
import { RazorpayPayButton } from '../../components/RazorpayPayButton'
import { RoadSignSvg } from '../../components/RoadSignSvg'
import { LicenceStatusBadge, ReadinessBadge } from '../../components/StatusBadge'
import { WebGLBoundary, isWebGLAvailable } from '../../components/three/WebGLBoundary'
import { useAuth } from '../../context/AuthContext'
import { extractApiError } from '../../services/api'
import {
  getLearnerDashboard,
  getLearnerTheoryTests,
  learnerCancelLesson,
  learnerGetTheoryAttempt,
  learnerGetTheoryResults,
  learnerSaveTheory,
  learnerStartTheory,
  learnerSubmitTheory,
} from '../../services/final'
import { formatDateTimeIST, formatLabel } from '../../utils/format'

const JourneyRoadmapScene = lazy(() => import('../../components/three/JourneyRoadmapScene'))

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const optionLabel = (opt) => opt?.option_text || opt?.text || ''

export function LearnerPortal() {
  const { user, logout } = useAuth()
  const qc = useQueryClient()
  const [customAmt, setCustomAmt] = useState('')
  const webglOk = useMemo(() => (typeof window !== 'undefined' ? isWebGLAvailable() : false), [])

  // Mock test runner state
  const theorySectionRef = useRef(null)
  const [activeAttempt, setActiveAttempt] = useState(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [localAnswers, setLocalAnswers] = useState({})
  const [remainingSec, setRemainingSec] = useState(0)
  const [resultData, setResultData] = useState(null)
  const [loadingAttemptId, setLoadingAttemptId] = useState(null)

  const dashQuery = useQuery({ queryKey: ['learner-portal'], queryFn: getLearnerDashboard })
  const testsQuery = useQuery({ queryKey: ['learner-theory-tests'], queryFn: getLearnerTheoryTests })

  const cancelMut = useMutation({
    mutationFn: ({ id, reason }) => learnerCancelLesson(id, reason),
    onSuccess: () => {
      toast.success('Lesson cancelled.')
      qc.invalidateQueries({ queryKey: ['learner-portal'] })
    },
    onError: (e) => toast.error(extractApiError(e)),
  })

  const scrollToTheory = () => {
    setTimeout(() => theorySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  const hydrateAttempt = (attempt) => {
    setActiveAttempt(attempt)
    setResultData(null)
    setCurrentIndex(0)
    const map = {}
    for (const q of attempt.questions || []) {
      if (q.selected_option_id) map[q.id] = q.selected_option_id
    }
    setLocalAnswers(map)
    scrollToTheory()
  }

  const startTestMut = useMutation({
    mutationFn: ({ mockTestId, enrollmentId }) =>
      learnerStartTheory({
        mock_test_id: mockTestId,
        enrollment_id: enrollmentId || null,
      }),
    onSuccess: (attempt) => {
      hydrateAttempt(attempt)
      toast.success(`Started: ${attempt.test_name}`)
      qc.invalidateQueries({ queryKey: ['learner-portal'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Could not start practice test.')),
  })

  const submitTestMut = useMutation({
    mutationFn: async () => {
      const answerList = Object.entries(localAnswers).map(([attempt_question_id, selected_option_id]) => ({
        attempt_question_id,
        selected_option_id,
      }))
      if (answerList.length > 0 && remainingSec > 0) {
        try {
          await learnerSaveTheory(activeAttempt.id, answerList)
        } catch {
          // If timer expired just before submit, proceed straight to server-side scoring
        }
      }
      return learnerSubmitTheory(activeAttempt.id)
    },
    onSuccess: (res) => {
      setResultData(res)
      setActiveAttempt(null)
      toast.success(`Test submitted! Score: ${Number(res.score_percentage).toFixed(0)}%`)
      qc.invalidateQueries({ queryKey: ['learner-portal'] })
      scrollToTheory()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to submit test.')),
  })

  // Live countdown timer for active mock test
  useEffect(() => {
    if (!activeAttempt || resultData) return
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(activeAttempt.expires_at).getTime() - Date.now()) / 1000)
      )
      setRemainingSec(diff)
    }
    updateTimer()
    const id = setInterval(updateTimer, 1000)
    return () => clearInterval(id)
  }, [activeAttempt, resultData])

  const handleSelectOption = async (attemptQuestionId, optionId) => {
    if (!activeAttempt || remainingSec <= 0) return
    setLocalAnswers((prev) => ({ ...prev, [attemptQuestionId]: optionId }))
    try {
      await learnerSaveTheory(activeAttempt.id, [
        { attempt_question_id: attemptQuestionId, selected_option_id: optionId },
      ])
    } catch {
      // Final sync happens on submit
    }
  }

  const handleResumeAttempt = async (attemptId) => {
    setLoadingAttemptId(attemptId)
    try {
      const attempt = await learnerGetTheoryAttempt(attemptId)
      hydrateAttempt(attempt)
    } catch (err) {
      toast.error(extractApiError(err, 'Could not resume this attempt.'))
    } finally {
      setLoadingAttemptId(null)
    }
  }

  const handleViewResults = async (attemptId) => {
    setLoadingAttemptId(attemptId)
    try {
      const res = await learnerGetTheoryResults(attemptId)
      setResultData(res)
      setActiveAttempt(null)
      scrollToTheory()
    } catch (err) {
      toast.error(extractApiError(err, 'Results are not available yet.'))
    } finally {
      setLoadingAttemptId(null)
    }
  }

  const d = dashQuery.data
  const primaryEnr = d?.enrollments?.[0]
  const milestones = primaryEnr?.milestones || []
  const availableTests = testsQuery.data || []
  const currentQ = activeAttempt?.questions?.[currentIndex]
  const answeredCount = Object.keys(localAnswers).length
  const timerStr = `${String(Math.floor(remainingSec / 60)).padStart(2, '0')}:${String(remainingSec % 60).padStart(2, '0')}`

  return (
    <div className="min-h-screen bg-[#F4F3EF] pb-20 sm:pb-10">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-sm sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0A0E17] text-[#F59E0B] shadow-sm">
            <Car className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-sm font-bold tracking-tight text-slate-900">MY DRIVING JOURNEY</p>
            <p className="text-[11px] font-medium text-slate-500">{user?.full_name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={scrollToTheory}
            className="hidden items-center gap-1.5 rounded-lg bg-[#0A0E17] px-3 py-1.5 text-xs font-semibold text-[#F59E0B] hover:bg-slate-800 sm:inline-flex"
          >
            <BookOpenCheck className="h-3.5 w-3.5" /> Mock Tests
          </button>
          <NotificationBell />
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" /> Logout
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {dashQuery.isLoading || !d ? (
          <div className="flex items-center justify-center py-20 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading your driving journey...
          </div>
        ) : (
          <>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                Welcome back, {d.learner.full_name}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Instructor: <b>{d.learner.assigned_instructor || 'Unassigned'}</b> · Vehicle: <b>{d.learner.assigned_vehicle || 'Unassigned'}</b>
              </p>
            </motion.div>

            {/* Interactive 3D Learning Roadmap */}
            {primaryEnr && milestones.length > 0 && (
              <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0A0E17] text-white shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#F59E0B]" />
                    <h2 className="font-display text-sm font-semibold">
                      Interactive 3D Learning Roadmap — {primaryEnr.course_name}
                    </h2>
                  </div>
                  <span className="rounded-full bg-[#F59E0B]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#F59E0B]">
                    {milestones.filter((m) => m.done).length} / {milestones.length} Milestones
                  </span>
                </div>
                <div className="h-56 w-full sm:h-64">
                  {webglOk ? (
                    <WebGLBoundary fallback={<div className="fg-road-fallback h-full w-full" />}>
                      <Suspense fallback={<div className="fg-road-fallback h-full w-full" />}>
                        <JourneyRoadmapScene milestones={milestones} vehicleType={primaryEnr.vehicle_type} />
                      </Suspense>
                    </WebGLBoundary>
                  ) : (
                    <div className="fg-road-fallback flex h-full items-center justify-center text-xs text-slate-300">
                      Accessible milestone timeline below
                    </div>
                  )}
                </div>
                {/* Accessible HTML Milestone Alternative */}
                <ol
                  className="grid grid-cols-2 gap-2 border-t border-white/10 bg-[#070B12]/70 p-4 text-xs sm:grid-cols-5"
                  aria-label="Driving journey milestones"
                >
                  {milestones.map((m, idx) => {
                    const current = !m.done && (idx === 0 || milestones[idx - 1]?.done)
                    return (
                      <li
                        key={m.key}
                        className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 ${
                          m.done
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : current
                              ? 'bg-[#F59E0B]/15 text-[#F59E0B] ring-1 ring-[#F59E0B]/40'
                              : 'text-slate-400'
                        }`}
                      >
                        {m.done ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate font-medium">{m.label}</span>
                      </li>
                    )
                  })}
                </ol>
              </section>
            )}

            {/* PRACTICE MOCK TESTS — LEARNER ONLY */}
            <section
              ref={theorySectionRef}
              id="practice-mock-tests"
              className="scroll-mt-20 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                    <BookOpenCheck className="h-5 w-5 text-amber-500" />
                    Theory Practice &amp; Mock Tests
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Internal practice exams (not official RTO tests). Does not deduct practical lesson credits. Your administrator can review submitted scores.
                  </p>
                </div>
                {(activeAttempt || resultData) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAttempt(null)
                      setResultData(null)
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back to Tests
                  </button>
                )}
              </div>

              {/* Active Mock Test Runner */}
              {activeAttempt && !resultData && currentQ && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0A0E17] px-4 py-3 text-white">
                    <div>
                      <h3 className="font-display text-base font-bold">{activeAttempt.test_name}</h3>
                      <p className="text-xs text-slate-300">
                        Question {currentIndex + 1} of {activeAttempt.total_questions} · Answered {answeredCount}/{activeAttempt.total_questions}
                      </p>
                    </div>
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 font-mono text-sm font-bold ${
                        remainingSec <= 60
                          ? 'border-red-400 bg-red-500/20 text-red-200'
                          : 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#F59E0B]'
                      }`}
                    >
                      <Clock className="h-4 w-4" />
                      {timerStr}
                    </div>
                  </div>

                  {remainingSec <= 0 && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
                      Time is up! Click <b>Submit Practice Test</b> below to finalize and view your score.
                    </div>
                  )}

                  {/* Question Navigator */}
                  <div className="flex flex-wrap gap-1.5">
                    {activeAttempt.questions.map((q, idx) => {
                      const answered = Boolean(localAnswers[q.id])
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => setCurrentIndex(idx)}
                          className={`h-8 w-8 rounded-lg font-mono text-xs font-bold transition ${
                            idx === currentIndex
                              ? 'bg-[#0A0E17] text-[#F59E0B] ring-2 ring-[#F59E0B]/50'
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

                  {/* Question & Options */}
                  <div className="space-y-4 rounded-xl border border-slate-200 bg-[#F4F3EF]/60 p-4 sm:p-5">
                    <div className="flex flex-col items-start gap-4 sm:flex-row">
                      {currentQ.sign_svg_key && (
                        <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
                          <RoadSignSvg signKey={currentQ.sign_svg_key} className="h-20 w-20" />
                        </div>
                      )}
                      <div className="flex-1">
                        <span className="inline-block rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-700">
                          {formatLabel(currentQ.category)}
                        </span>
                        <p className="mt-2 text-base font-semibold text-slate-900">
                          {currentQ.question_text}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {(currentQ.options || []).map((opt, optIdx) => {
                        const selected = localAnswers[currentQ.id] === opt.id
                        const label = optionLabel(opt)
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={remainingSec <= 0}
                            onClick={() => handleSelectOption(currentQ.id, opt.id)}
                            className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition disabled:opacity-60 ${
                              selected
                                ? 'border-[#0A0E17] bg-[#0A0E17] font-semibold text-white shadow-sm ring-2 ring-[#F59E0B]/60'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-amber-400 hover:bg-amber-50/40'
                            }`}
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                                selected
                                  ? 'bg-[#F59E0B] text-[#0A0E17]'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {OPTION_LETTERS[optIdx] || optIdx + 1}
                            </span>
                            <span className="flex-1 leading-snug">{label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={currentIndex === 0}
                        onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={currentIndex === activeAttempt.total_questions - 1}
                        onClick={() => setCurrentIndex((i) => Math.min(activeAttempt.total_questions - 1, i + 1))}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={submitTestMut.isPending}
                      onClick={() => {
                        if (
                          remainingSec <= 0 ||
                          window.confirm(
                            `Submit your practice test now? (${answeredCount}/${activeAttempt.total_questions} answered)`
                          )
                        ) {
                          submitTestMut.mutate()
                        }
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {submitTestMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                      Submit Practice Test
                    </button>
                  </div>
                </div>
              )}

              {/* Results Review View */}
              {resultData && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        {resultData.test_name} — Results
                      </h3>
                      <p className="text-xs text-slate-500">
                        Pass threshold {Number(resultData.pass_percentage)}% · Submitted {formatDateTimeIST(resultData.submitted_at || resultData.started_at)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-bold ${
                        resultData.passed
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {resultData.passed ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                      {resultData.passed ? 'PASSED' : 'NEEDS PRACTICE'} · {Number(resultData.score_percentage).toFixed(0)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl bg-emerald-50 p-3">
                      <p className="font-display text-2xl font-bold text-emerald-700">{resultData.correct_count}</p>
                      <p className="text-xs text-emerald-800">Correct</p>
                    </div>
                    <div className="rounded-xl bg-red-50 p-3">
                      <p className="font-display text-2xl font-bold text-red-700">{resultData.incorrect_count}</p>
                      <p className="text-xs text-red-800">Incorrect</p>
                    </div>
                    <div className="rounded-xl bg-slate-100 p-3">
                      <p className="font-display text-2xl font-bold text-slate-700">{resultData.unanswered_count}</p>
                      <p className="text-xs text-slate-600">Unanswered</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {(resultData.questions || []).map((q) => {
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
                                      {isSelected && !isRight && <span className="ml-1.5 text-[10px] font-bold uppercase text-red-700">(Your choice)</span>}
                                    </div>
                                  )
                                })}
                              </div>
                              <p className="mt-2 text-slate-700">
                                Your answer: <b>{optionLabel(selectedOpt) || 'Unanswered'}</b> · Correct: <b className="text-emerald-700">{optionLabel(correctOpt)}</b>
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

              {/* Available Tests + Past Attempts */}
              {!activeAttempt && !resultData && (
                <div className="space-y-5">
                  <div>
                    <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Available Practice Tests
                    </h3>
                    {testsQuery.isLoading ? (
                      <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin" /> Loading tests...
                      </div>
                    ) : availableTests.length === 0 ? (
                      <p className="text-xs text-slate-500">No active mock tests available right now.</p>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {availableTests.map((t) => (
                          <div
                            key={t.id}
                            className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-[#F4F3EF]/60 p-4 transition hover:border-amber-400"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[10px] font-bold text-amber-600">{t.code}</span>
                                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 border border-slate-200">
                                  {t.vehicle_applicability === 'BOTH' ? 'Car & Scooter' : formatLabel(t.vehicle_applicability)}
                                </span>
                              </div>
                              <h4 className="mt-1 font-display text-base font-bold text-slate-900">{t.name}</h4>
                              {t.description && <p className="mt-0.5 text-xs text-slate-500">{t.description}</p>}
                              <p className="mt-2 text-xs font-medium text-slate-700">
                                {t.question_count} questions · {t.duration_minutes} min · Pass {Number(t.pass_percentage)}%
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={startTestMut.isPending}
                              onClick={() =>
                                startTestMut.mutate({
                                  mockTestId: t.id,
                                  enrollmentId: primaryEnr?.id || null,
                                })
                              }
                              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A0E17] px-4 py-2 text-xs font-semibold text-[#F59E0B] hover:bg-slate-800 disabled:opacity-50"
                            >
                              {startTestMut.isPending ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Play className="h-3.5 w-3.5" />
                              )}
                              Start Mock Test
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      My Attempt History
                    </h3>
                    {d.theory_attempts.length === 0 ? (
                      <p className="text-xs text-slate-500">You have not attempted a mock test yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                        {d.theory_attempts.map((t) => (
                          <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                            <div>
                              <p className="font-semibold text-slate-900">{t.test_name}</p>
                              <p className="text-slate-500">{formatDateTimeIST(t.started_at)} · {formatLabel(t.status)}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              {t.score_percentage != null && (
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                                    t.passed
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                      : 'border-red-200 bg-red-50 text-red-700'
                                  }`}
                                >
                                  {t.passed ? 'PASS' : 'NEEDS PRACTICE'} · {Number(t.score_percentage).toFixed(0)}%
                                </span>
                              )}
                              {t.status === 'IN_PROGRESS' ? (
                                <button
                                  type="button"
                                  disabled={loadingAttemptId === t.id}
                                  onClick={() => handleResumeAttempt(t.id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#0A0E17] px-3 py-1.5 font-semibold text-[#F59E0B] hover:bg-slate-800 disabled:opacity-50"
                                >
                                  {loadingAttemptId === t.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Play className="h-3 w-3" />
                                  )}
                                  Resume
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={loadingAttemptId === t.id}
                                  onClick={() => handleViewResults(t.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                >
                                  {loadingAttemptId === t.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Eye className="h-3 w-3" />
                                  )}
                                  View Review
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Enrollments & Payments */}
            {d.enrollments.map((enr) => (
              <section key={enr.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">{enr.course_name}</h2>
                    <p className="text-xs text-slate-500">
                      {enr.vehicle_type} · {enr.duration_minutes} min lessons · {enr.status}
                    </p>
                  </div>
                  <ReadinessBadge status={enr.latest_readiness} />
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-[#F4F3EF] p-3">
                    <p className="text-[11px] text-slate-500">Completed</p>
                    <p className="font-display text-xl font-bold text-emerald-700">
                      {enr.completed_practical_lessons}/{enr.total_lessons}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F4F3EF] p-3">
                    <p className="text-[11px] text-slate-500">Available Credits</p>
                    <p className="font-display text-xl font-bold text-slate-900">{enr.available_lessons}</p>
                  </div>
                  <div className="rounded-xl bg-[#F4F3EF] p-3">
                    <p className="text-[11px] text-slate-500">Reserved</p>
                    <p className="font-display text-xl font-bold text-amber-600">{enr.reserved_lessons}</p>
                  </div>
                  <div className="rounded-xl bg-[#F4F3EF] p-3">
                    <p className="text-[11px] text-slate-500">Balance Due</p>
                    <p className="font-display text-xl font-bold text-rose-700">
                      ₹{Number(enr.billing.outstanding_balance).toFixed(0)}
                    </p>
                  </div>
                </div>

                {Number(enr.billing.outstanding_balance) > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/70 bg-amber-50/60 p-3">
                    <RazorpayPayButton
                      enrollmentId={enr.id}
                      amount={Math.min(
                        Number(enr.billing.half_installment_suggested),
                        Number(enr.billing.outstanding_balance)
                      )}
                      installmentLabel="Installment"
                      label={`Pay ₹${Math.min(
                        Number(enr.billing.half_installment_suggested),
                        Number(enr.billing.outstanding_balance)
                      ).toFixed(0)} (Test Mode)`}
                      onSuccess={() => qc.invalidateQueries({ queryKey: ['learner-portal'] })}
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Other ₹"
                      value={customAmt}
                      onChange={(e) => setCustomAmt(e.target.value)}
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    />
                    {customAmt && (
                      <RazorpayPayButton
                        enrollmentId={enr.id}
                        amount={customAmt}
                        label="Pay Custom"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                        onSuccess={() => {
                          setCustomAmt('')
                          qc.invalidateQueries({ queryKey: ['learner-portal'] })
                        }}
                      />
                    )}
                  </div>
                )}
              </section>
            ))}

            {/* Lessons & Licence Status */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
                <h3 className="mb-1 font-display text-sm font-bold text-slate-900">My Lessons</h3>
                <p className="mb-3 text-[11px] text-slate-500">
                  Free cancellation up to 3 hours before scheduled start.
                </p>
                {d.lessons.length === 0 ? (
                  <p className="text-xs text-slate-500">No lessons scheduled yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {d.lessons.map((l) => (
                      <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">{formatDateTimeIST(l.start_time)}</p>
                          <p className="text-slate-500">{l.instructor_name} · {l.vehicle_label}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium">
                            {l.status}
                          </span>
                          {l.status === 'SCHEDULED' && (
                            <button
                              type="button"
                              onClick={() => {
                                const reason = window.prompt('Reason for cancelling (free >=3h before):')
                                if (reason) cancelMut.mutate({ id: l.id, reason })
                              }}
                              className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-medium text-red-700"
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

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="mb-2 font-display text-sm font-bold text-slate-900">Licence Status</h3>
                {d.licence_applications.length === 0 ? (
                  <p className="text-xs text-slate-500">No licence application started.</p>
                ) : (
                  d.licence_applications.map((a) => (
                    <div key={a.id} className="flex items-center justify-between py-1.5 text-xs">
                      <span>{a.licence_category} ({a.service_mode})</span>
                      <LicenceStatusBadge status={a.status} />
                    </div>
                  ))
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

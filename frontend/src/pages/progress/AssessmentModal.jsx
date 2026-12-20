import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Star } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../../components/Modal'
import { extractApiError } from '../../services/api'
import {
  createLessonAssessment,
  getLessonAssessment,
  listSkills,
  updateLessonAssessment,
} from '../../services/progress'

const RATING_LABELS = {
  1: 'Needs significant improvement',
  2: 'Beginner',
  3: 'Developing',
  4: 'Competent',
  5: 'Independent & confident',
}

export function AssessmentModal({ open, onClose, lesson, vehicleType = 'CAR' }) {
  const queryClient = useQueryClient()
  const lessonId = lesson?.id

  const existingQuery = useQuery({
    queryKey: ['lesson-assessment', lessonId],
    queryFn: async () => {
      try {
        return await getLessonAssessment(lessonId)
      } catch (err) {
        if (err?.response?.status === 404) return null
        throw err
      }
    },
    enabled: Boolean(open && lessonId),
  })

  const skillsQuery = useQuery({
    queryKey: ['skills', vehicleType],
    queryFn: () => listSkills(vehicleType),
    enabled: Boolean(open),
  })

  const [overallRating, setOverallRating] = useState(3)
  const [observations, setObservations] = useState('')
  const [mistakes, setMistakes] = useState('')
  const [recommendations, setRecommendations] = useState('')
  const [safetyConcerns, setSafetyConcerns] = useState('')
  const [ratingsMap, setRatingsMap] = useState({})

  useEffect(() => {
    if (!open) return
    const existing = existingQuery.data
    if (existing) {
      setOverallRating(existing.overall_rating)
      setObservations(existing.observations || '')
      setMistakes(existing.mistakes_and_improvements || '')
      setRecommendations(existing.next_lesson_recommendations || '')
      setSafetyConcerns(existing.safety_concerns || '')
      const map = {}
      for (const r of existing.skill_ratings || []) {
        map[r.skill_id] = { rating: r.rating, notes: r.notes || '' }
      }
      setRatingsMap(map)
    } else {
      setOverallRating(3)
      setObservations('')
      setMistakes('')
      setRecommendations('')
      setSafetyConcerns('')
      setRatingsMap({})
    }
  }, [open, existingQuery.data, lessonId])

  const saveMutation = useMutation({
    mutationFn: async () => {
      const skill_ratings = Object.entries(ratingsMap)
        .filter(([, val]) => val && val.rating >= 1 && val.rating <= 5)
        .map(([skill_id, val]) => ({
          skill_id,
          rating: Number(val.rating),
          notes: val.notes || null,
        }))
      const payload = {
        overall_rating: Number(overallRating),
        observations: observations || null,
        mistakes_and_improvements: mistakes || null,
        next_lesson_recommendations: recommendations || null,
        safety_concerns: safetyConcerns || null,
        skill_ratings,
      }
      if (existingQuery.data) {
        return updateLessonAssessment(lessonId, payload)
      }
      return createLessonAssessment(lessonId, payload)
    },
    onSuccess: () => {
      toast.success(existingQuery.data ? 'Assessment updated.' : 'Assessment saved.')
      queryClient.invalidateQueries({ queryKey: ['lesson-assessment', lessonId] })
      queryClient.invalidateQueries({ queryKey: ['enrollment-progress'] })
      queryClient.invalidateQueries({ queryKey: ['enrollment-assessments'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
      onClose()
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to save assessment.')),
  })

  const setSkillRating = (skillId, rating) => {
    setRatingsMap((prev) => {
      const current = prev[skillId]
      if (current?.rating === rating) {
        const next = { ...prev }
        delete next[skillId]
        return next
      }
      return { ...prev, [skillId]: { rating, notes: current?.notes || '' } }
    })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existingQuery.data ? 'Edit Lesson Assessment' : 'Add Lesson Assessment'}
      description="Record instructor feedback and skill ratings. Saving does not deduct lesson credits."
      size="xl"
    >
      {existingQuery.isLoading || skillsQuery.isLoading ? (
        <div className="flex items-center justify-center py-10 text-sm text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading assessment form...
        </div>
      ) : (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            saveMutation.mutate()
          }}
        >
          {/* Overall rating */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Overall Performance ({overallRating}/5 — {RATING_LABELS[overallRating]})
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setOverallRating(n)}
                  className={`flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                    overallRating === n
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${overallRating >= n ? 'fill-current' : ''}`} />
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Skill ratings */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Skills Covered ({vehicleType}) — click a rating 1–5 (click again to clear)
            </label>
            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/40">
              {(skillsQuery.data || []).map((skill) => {
                const selected = ratingsMap[skill.id]?.rating
                return (
                  <div key={skill.id} className="flex flex-col justify-between gap-2 px-3 py-2.5 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">{skill.name}</p>
                      {skill.description && (
                        <p className="truncate text-xs text-slate-500">{skill.description}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {[1, 2, 3, 4, 5].map((score) => (
                        <button
                          key={score}
                          type="button"
                          title={RATING_LABELS[score]}
                          onClick={() => setSkillRating(skill.id, score)}
                          className={`h-7 w-7 rounded-md border text-xs font-semibold transition ${
                            selected === score
                              ? score <= 2
                                ? 'border-amber-500 bg-amber-500 text-white'
                                : score === 3
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Instructor Observations</label>
              <textarea
                rows={3}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="What went well during the lesson..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Mistakes &amp; Improvement Areas</label>
              <textarea
                rows={3}
                value={mistakes}
                onChange={(e) => setMistakes(e.target.value)}
                placeholder="Specific corrections needed..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Recommendations for Next Lesson</label>
              <textarea
                rows={2}
                value={recommendations}
                onChange={(e) => setRecommendations(e.target.value)}
                placeholder="Focus areas for upcoming session..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Safety Concerns (optional)</label>
              <textarea
                rows={2}
                value={safetyConcerns}
                onChange={(e) => setSafetyConcerns(e.target.value)}
                placeholder="Any critical safety notes..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Assessment
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

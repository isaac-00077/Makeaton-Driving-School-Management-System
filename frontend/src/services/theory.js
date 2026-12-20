import { api } from './api'

export async function listTheoryQuestions(params = {}) {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  )
  const { data } = await api.get('/theory/questions', { params: clean })
  return data
}

export async function createTheoryQuestion(payload) {
  const { data } = await api.post('/theory/questions', payload)
  return data
}

export async function updateTheoryQuestion(questionId, payload) {
  const { data } = await api.patch(`/theory/questions/${questionId}`, payload)
  return data
}

export async function listMockTests(includeInactive = false) {
  const { data } = await api.get('/theory/tests', {
    params: { include_inactive: includeInactive },
  })
  return data
}

export async function createMockTest(payload) {
  const { data } = await api.post('/theory/tests', payload)
  return data
}

export async function startTheoryAttempt(payload) {
  const { data } = await api.post('/theory/attempts/start', payload)
  return data
}

export async function getTheoryAttempt(attemptId) {
  const { data } = await api.get(`/theory/attempts/${attemptId}`)
  return data
}

export async function saveTheoryAnswers(attemptId, answers) {
  const { data } = await api.put(`/theory/attempts/${attemptId}/answers`, { answers })
  return data
}

export async function submitTheoryAttempt(attemptId) {
  const { data } = await api.post(`/theory/attempts/${attemptId}/submit`)
  return data
}

export async function getTheoryAttemptResults(attemptId) {
  const { data } = await api.get(`/theory/attempts/${attemptId}/results`)
  return data
}

export async function listAllTheoryAttempts(params = {}) {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  )
  const { data } = await api.get('/theory/attempts', { params: clean })
  return data
}

export async function listLearnerTheoryAttempts(learnerId) {
  const { data } = await api.get(`/learners/${learnerId}/theory-attempts`)
  return data
}

import { api } from './api'

export async function fetchEnrollments(filters = {}) {
  const params = {
    page: filters.page ?? 1,
    page_size: filters.page_size ?? 10,
  }
  if (filters.search?.trim()) params.search = filters.search.trim()
  if (filters.course_id) params.course_id = filters.course_id
  if (filters.learner_id) params.learner_id = filters.learner_id
  if (filters.status) params.status = filters.status

  const { data } = await api.get('/enrollments', { params })
  return data
}

export async function fetchEnrollment(id) {
  const { data } = await api.get(`/enrollments/${id}`)
  return data
}

export async function fetchLearnerEnrollments(learnerId) {
  const { data } = await api.get(`/learners/${learnerId}/enrollments`)
  return data
}

export async function createEnrollment(payload) {
  const { data } = await api.post('/enrollments', payload)
  return data
}

export async function fetchEnrollmentCredits(id) {
  const { data } = await api.get(`/enrollments/${id}/credits`)
  return data
}

export async function fetchCreditTransactions(id) {
  const { data } = await api.get(`/enrollments/${id}/credit-transactions`)
  return data
}

export async function allocateExtraLessons(id, payload) {
  const { data } = await api.post(`/enrollments/${id}/extra-lessons`, payload)
  return data
}

export async function cancelEnrollment(id) {
  const { data } = await api.patch(`/enrollments/${id}/cancel`)
  return data
}

export async function completeEnrollment(id) {
  const { data } = await api.patch(`/enrollments/${id}/complete`)
  return data
}

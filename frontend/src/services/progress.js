import { api } from './api'

export async function listSkills(vehicleType) {
  const params = vehicleType ? { vehicle_type: vehicleType } : {}
  const { data } = await api.get('/skills', { params })
  return data
}

export async function getLessonAssessment(lessonId) {
  const { data } = await api.get(`/lessons/${lessonId}/assessment`)
  return data
}

export async function createLessonAssessment(lessonId, payload) {
  const { data } = await api.post(`/lessons/${lessonId}/assessment`, payload)
  return data
}

export async function updateLessonAssessment(lessonId, payload) {
  const { data } = await api.patch(`/lessons/${lessonId}/assessment`, payload)
  return data
}

export async function getEnrollmentProgress(enrollmentId) {
  const { data } = await api.get(`/enrollments/${enrollmentId}/progress`)
  return data
}

export async function listEnrollmentAssessments(enrollmentId) {
  const { data } = await api.get(`/enrollments/${enrollmentId}/assessments`)
  return data
}

export async function listEnrollmentReadiness(enrollmentId) {
  const { data } = await api.get(`/enrollments/${enrollmentId}/readiness`)
  return data
}

export async function createEnrollmentReadiness(enrollmentId, payload) {
  const { data } = await api.post(`/enrollments/${enrollmentId}/readiness`, payload)
  return data
}

export async function listTrainingSessions(enrollmentId) {
  const { data } = await api.get(`/enrollments/${enrollmentId}/training-sessions`)
  return data
}

export async function createTrainingSession(enrollmentId, payload) {
  const { data } = await api.post(`/enrollments/${enrollmentId}/training-sessions`, payload)
  return data
}

export async function updateTrainingSession(sessionId, payload) {
  const { data } = await api.patch(`/training-sessions/${sessionId}`, payload)
  return data
}

import { api } from './api'

export async function listLicenceApplications(params = {}) {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  )
  const { data } = await api.get('/licence-applications', { params: clean })
  return data
}

export async function createLicenceApplication(payload) {
  const { data } = await api.post('/licence-applications', payload)
  return data
}

export async function getLicenceApplication(applicationId) {
  const { data } = await api.get(`/licence-applications/${applicationId}`)
  return data
}

export async function updateLicenceApplication(applicationId, payload) {
  const { data } = await api.patch(`/licence-applications/${applicationId}`, payload)
  return data
}

export async function getLicenceEligibility(applicationId) {
  const { data } = await api.get(`/licence-applications/${applicationId}/eligibility`)
  return data
}

export async function saveLearnerLicence(applicationId, payload) {
  const { data } = await api.post(`/licence-applications/${applicationId}/learner-licence`, payload)
  return data
}

export async function getLicenceHistory(applicationId) {
  const { data } = await api.get(`/licence-applications/${applicationId}/history`)
  return data
}

export async function bookDrivingTest(applicationId, payload) {
  const { data } = await api.post(`/licence-applications/${applicationId}/driving-tests`, payload)
  return data
}

export async function rescheduleDrivingTest(testId, payload) {
  const { data } = await api.patch(`/driving-tests/${testId}/reschedule`, payload)
  return data
}

export async function cancelDrivingTest(testId, reason) {
  const { data } = await api.post(`/driving-tests/${testId}/cancel`, { reason: reason || null })
  return data
}

export async function recordDrivingTestResult(testId, payload) {
  const { data } = await api.post(`/driving-tests/${testId}/result`, payload)
  return data
}

export async function savePermanentLicence(applicationId, payload) {
  const { data } = await api.post(`/licence-applications/${applicationId}/permanent-licence`, payload)
  return data
}

export async function listGovernmentFees(applicationId) {
  const { data } = await api.get(`/licence-applications/${applicationId}/government-fees`)
  return data
}

export async function addGovernmentFee(applicationId, payload) {
  const { data } = await api.post(`/licence-applications/${applicationId}/government-fees`, payload)
  return data
}

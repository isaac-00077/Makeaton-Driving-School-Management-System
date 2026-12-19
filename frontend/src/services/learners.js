import { api } from './api'

export async function fetchLearners(filters = {}) {
  const params = {
    page: filters.page ?? 1,
    page_size: filters.page_size ?? 10,
  }
  if (filters.search?.trim()) params.search = filters.search.trim()
  if (filters.status) params.status = filters.status
  if (filters.vehicle_type) params.vehicle_type = filters.vehicle_type

  const { data } = await api.get('/learners', { params })
  return data
}

export async function fetchLearner(id) {
  const { data } = await api.get(`/learners/${id}`)
  return data
}

export async function createLearner(payload) {
  const { data } = await api.post('/learners', payload)
  return data
}

export async function updateLearner(id, payload) {
  const { data } = await api.patch(`/learners/${id}`, payload)
  return data
}

export async function deactivateLearner(id) {
  const { data } = await api.patch(`/learners/${id}/deactivate`)
  return data
}

export async function reactivateLearner(id) {
  const { data } = await api.patch(`/learners/${id}/reactivate`)
  return data
}

export async function fetchLearnerRecommendations(id) {
  const { data } = await api.get(`/learners/${id}/recommendations`)
  return data
}

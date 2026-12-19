import { api } from './api'

export async function fetchInstructors(filters = {}) {
  const params = {}
  if (filters.search?.trim()) params.search = filters.search.trim()
  if (filters.status) params.status = filters.status
  if (filters.vehicle_qualification) params.vehicle_qualification = filters.vehicle_qualification

  const { data } = await api.get('/instructors', { params })
  return data
}

export async function fetchInstructor(id) {
  const { data } = await api.get(`/instructors/${id}`)
  return data
}

export async function createInstructor(payload) {
  const { data } = await api.post('/instructors', payload)
  return data
}

export async function updateInstructor(id, payload) {
  const { data } = await api.patch(`/instructors/${id}`, payload)
  return data
}

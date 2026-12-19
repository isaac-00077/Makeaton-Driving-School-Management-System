import { api } from './api'

export async function fetchCourses(filters = {}) {
  const params = {
    page: filters.page ?? 1,
    page_size: filters.page_size ?? 50,
  }
  if (filters.search?.trim()) params.search = filters.search.trim()
  if (filters.vehicle_type) params.vehicle_type = filters.vehicle_type
  if (filters.pricing_type) params.pricing_type = filters.pricing_type
  if (filters.is_active !== '' && filters.is_active !== undefined && filters.is_active !== null) {
    params.is_active = filters.is_active
  }

  const { data } = await api.get('/courses', { params })
  return data
}

export async function fetchCourse(id) {
  const { data } = await api.get(`/courses/${id}`)
  return data
}

export async function createCourse(payload) {
  const { data } = await api.post('/courses', payload)
  return data
}

export async function updateCourse(id, payload) {
  const { data } = await api.patch(`/courses/${id}`, payload)
  return data
}

export async function activateCourse(id) {
  const { data } = await api.patch(`/courses/${id}/activate`)
  return data
}

export async function deactivateCourse(id) {
  const { data } = await api.patch(`/courses/${id}/deactivate`)
  return data
}

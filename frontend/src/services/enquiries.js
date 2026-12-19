import { api } from './api'

export async function fetchEnquiries(filters = {}) {
  const params = {
    page: filters.page ?? 1,
    page_size: filters.page_size ?? 10,
  }
  if (filters.search?.trim()) params.search = filters.search.trim()
  if (filters.status) params.status = filters.status
  if (filters.source) params.source = filters.source
  if (filters.vehicle_type) params.vehicle_type = filters.vehicle_type

  const { data } = await api.get('/enquiries', { params })
  return data
}

export async function fetchEnquiry(id) {
  const { data } = await api.get(`/enquiries/${id}`)
  return data
}

export async function createEnquiry(payload) {
  const { data } = await api.post('/enquiries', payload)
  return data
}

export async function updateEnquiry(id, payload) {
  const { data } = await api.patch(`/enquiries/${id}`, payload)
  return data
}

export async function convertEnquiry(id) {
  const { data } = await api.post(`/enquiries/${id}/convert`)
  return data
}

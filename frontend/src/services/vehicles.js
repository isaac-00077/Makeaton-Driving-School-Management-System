import { api } from './api'

export async function fetchVehicles(filters = {}) {
  const params = {}
  if (filters.search?.trim()) params.search = filters.search.trim()
  if (filters.status) params.status = filters.status
  if (filters.vehicle_type) params.vehicle_type = filters.vehicle_type

  const { data } = await api.get('/vehicles', { params })
  return data
}

export async function fetchVehicle(id) {
  const { data } = await api.get(`/vehicles/${id}`)
  return data
}

export async function createVehicle(payload) {
  const { data } = await api.post('/vehicles', payload)
  return data
}

export async function updateVehicle(id, payload) {
  const { data } = await api.patch(`/vehicles/${id}`, payload)
  return data
}

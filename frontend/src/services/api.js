import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'

let accessToken = null
let onUnauthorized = null

export function setAuthToken(token) {
  accessToken = token
}

export function registerUnauthorizedHandler(handler) {
  onUnauthorized = handler
}

export const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
})

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const requestUrl = error?.config?.url ?? ''
    if (status === 401 && !requestUrl.includes('/auth/login')) {
      accessToken = null
      onUnauthorized?.()
    }
    return Promise.reject(error)
  }
)

export function extractApiError(error, fallback = 'Something went wrong. Please try again.') {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data
    if (data?.errors && data.errors.length > 0) {
      return `${data.detail ?? 'Validation error'}: ${data.errors[0].message}`
    }
    if (data?.detail) {
      return data.detail
    }
    if (error.message === 'Network Error') {
      return 'Unable to connect to the FirstGear backend server. Verify it is running on port 8000.'
    }
  }
  return fallback
}

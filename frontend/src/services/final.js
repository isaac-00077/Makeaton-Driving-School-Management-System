import { api } from './api'

// --- Payments & Billing ---
export const getBillingSettings = async () => (await api.get('/billing/settings')).data
export const updateBillingSettings = async (payload) => (await api.patch('/billing/settings', payload)).data
export const getEnrollmentBilling = async (id) => (await api.get(`/billing/enrollments/${id}/summary`)).data
export const listPayments = async (params = {}) => (await api.get('/payments', { params })).data
export const createPaymentOrder = async (payload) => (await api.post('/payments/orders', payload)).data
export const verifyRazorpayPayment = async (payload) => (await api.post('/payments/verify', payload)).data
export const recordManualPayment = async (payload) => (await api.post('/payments/manual', payload)).data
export const reconcilePayment = async (id) => (await api.post(`/payments/${id}/reconcile`)).data
export const refundPayment = async (id, payload) => (await api.post(`/payments/${id}/refund`, payload)).data
export const listInvoices = async (params = {}) => (await api.get('/invoices', { params })).data
export const createInvoice = async (payload) => (await api.post('/invoices', payload)).data
export const fetchPdfBlob = async (path) => (await api.get(path, { responseType: 'blob' })).data

// --- Fleet Maintenance & Expenses ---
export const listMaintenance = async (params = {}) => (await api.get('/fleet/maintenance', { params })).data
export const createMaintenance = async (payload) => (await api.post('/fleet/maintenance', payload)).data
export const updateMaintenance = async (id, payload) => (await api.patch(`/fleet/maintenance/${id}`, payload)).data
export const reportVehicleIssue = async (payload) => (await api.post('/fleet/report-issue', payload)).data
export const getImpactedLessons = async (vehicleId) => (await api.get(`/fleet/vehicles/${vehicleId}/impacted-lessons`)).data
export const listVehicleDocs = async (params = {}) => (await api.get('/fleet/documents', { params })).data
export const createVehicleDoc = async (payload) => (await api.post('/fleet/documents', payload)).data
export const listExpenses = async (params = {}) => (await api.get('/fleet/expenses', { params })).data
export const createExpense = async (payload) => (await api.post('/fleet/expenses', payload)).data
export const listFines = async () => (await api.get('/fleet/fines')).data
export const createFine = async (payload) => (await api.post('/fleet/fines', payload)).data

// --- Payroll ---
export const listPayrolls = async (params = {}) => (await api.get('/payroll', { params })).data
export const generatePayroll = async (payload) => (await api.post('/payroll/generate', payload)).data
export const approvePayroll = async (id) => (await api.post(`/payroll/${id}/approve`)).data
export const payPayroll = async (id, payload) => (await api.post(`/payroll/${id}/pay`, payload)).data

// --- Notifications ---
export const listNotifications = async (unreadOnly = false) =>
  (await api.get('/notifications', { params: { unread_only: unreadOnly } })).data
export const getUnreadCount = async () => (await api.get('/notifications/unread-count')).data
export const markNotificationRead = async (id) => (await api.post(`/notifications/${id}/read`)).data
export const markAllNotificationsRead = async () => (await api.post('/notifications/mark-all-read')).data
export const generateDueReminders = async () => (await api.post('/notifications/generate-reminders')).data

// --- User Accounts & Parent Links ---
export const getPublicCourses = async () => (await api.get('/public/courses')).data
export const getUnlinkedProfiles = async () => (await api.get('/auth/unlinked-profiles')).data
export const listUsers = async (role) => (await api.get('/auth/users', { params: role ? { role } : {} })).data
export const createUserAccount = async (payload) => (await api.post('/auth/users', payload)).data
export const toggleUserStatus = async (id, is_active) => (await api.patch(`/auth/users/${id}/status`, { is_active })).data
export const resetUserPassword = async (id, temporary_password) =>
  (await api.post(`/auth/users/${id}/reset-password`, { temporary_password, must_change_password: true })).data
export const changeOwnPassword = async (payload) => (await api.post('/auth/change-password', payload)).data
export const listParentLinks = async () => (await api.get('/auth/parent-links')).data
export const createParentLink = async (payload) => (await api.post('/auth/parent-links', payload)).data
export const revokeParentLink = async (id) => (await api.delete(`/auth/parent-links/${id}`)).data

// --- Role Portals ---
export const getLearnerDashboard = async () => (await api.get('/portal/learner/dashboard')).data
export const getLearnerAvailability = async (enrollment_id, date) =>
  (await api.get('/portal/learner/availability', { params: { enrollment_id, date } })).data
export const learnerBookLesson = async (payload) => (await api.post('/portal/learner/lessons', payload)).data
export const learnerCancelLesson = async (id, reason) =>
  (await api.post(`/portal/learner/lessons/${id}/cancel`, { origin: 'LEARNER', reason })).data
export const getLearnerTheoryTests = async () => (await api.get('/portal/learner/theory/tests')).data
export const learnerStartTheory = async (payload) => (await api.post('/portal/learner/theory/attempts/start', payload)).data
export const learnerGetTheoryAttempt = async (attemptId) =>
  (await api.get(`/portal/learner/theory/attempts/${attemptId}`)).data
export const learnerSaveTheory = async (attemptId, answers) =>
  (await api.put(`/portal/learner/theory/attempts/${attemptId}/answers`, { answers })).data
export const learnerSubmitTheory = async (attemptId) =>
  (await api.post(`/portal/learner/theory/attempts/${attemptId}/submit`)).data
export const learnerGetTheoryResults = async (attemptId) =>
  (await api.get(`/portal/learner/theory/attempts/${attemptId}/results`)).data

export const getInstructorDashboard = async () => (await api.get('/portal/instructor/dashboard')).data
export const instructorStartLesson = async (id, notes = '') =>
  (await api.post(`/portal/instructor/lessons/${id}/start`, { notes })).data
export const instructorCompleteLesson = async (id, payload) =>
  (await api.post(`/portal/instructor/lessons/${id}/complete`, payload)).data
export const instructorNoShowLesson = async (id, notes = '') =>
  (await api.post(`/portal/instructor/lessons/${id}/no-show`, { notes })).data
export const instructorAssessLesson = async (id, payload) =>
  (await api.post(`/portal/instructor/lessons/${id}/assessment`, payload)).data

export const getParentDashboard = async () => (await api.get('/portal/parent/dashboard')).data

// --- Analytics & Exports ---
export const getAnalyticsOverview = async (params = {}) => (await api.get('/analytics/overview', { params })).data
export const downloadReportCsv = async (reportType) => {
  const res = await api.get('/analytics/reports/export', {
    params: { report_type: reportType },
    responseType: 'blob',
  })
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = `firstgear-${reportType}-report.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export async function downloadPdfFromApi(path, filename) {
  const blob = await fetchPdfBlob(path)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

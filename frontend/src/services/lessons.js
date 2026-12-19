import { api } from './api'

export async function scheduleGet(path = '', params = {}) {
  return (await api.get('/lessons' + path, { params })).data
}

export async function saveLesson({ id, action, data }) {
  if (!id) return (await api.post('/lessons', data)).data
  const url = '/lessons/' + id + '/' + action
  return (action === 'reschedule' ? await api.patch(url, data) : await api.post(url, data)).data
}

export async function learnerEnrollments(id) {
  const { data } = await api.get('/learners/' + id + '/enrollments')
  return data.items ?? data
}

export async function enrollmentDetails(id) {
  return (await api.get('/enrollments/' + id)).data
}

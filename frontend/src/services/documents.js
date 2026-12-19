import { api } from './api'

export async function listLearnerDocuments(learnerId, includeReplaced = false) {
  const { data } = await api.get(`/learners/${learnerId}/documents`, {
    params: { include_replaced: includeReplaced },
  })
  return data
}

export async function uploadLearnerDocument(learnerId, { file, documentType, expiryDate, verificationNotes }, onUploadProgress) {
  const formData = new FormData()
  formData.append('document_type', documentType)
  if (expiryDate) formData.append('expiry_date', expiryDate)
  if (verificationNotes) formData.append('verification_notes', verificationNotes)
  formData.append('file', file)

  const { data } = await api.post(`/learners/${learnerId}/documents`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  })
  return data
}

export async function replaceLearnerDocument(documentId, { file, expiryDate, verificationNotes }, onUploadProgress) {
  const formData = new FormData()
  if (expiryDate) formData.append('expiry_date', expiryDate)
  if (verificationNotes) formData.append('verification_notes', verificationNotes)
  formData.append('file', file)

  const { data } = await api.post(`/documents/${documentId}/replace`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  })
  return data
}

export async function updateDocumentVerification(documentId, payload) {
  const { data } = await api.patch(`/documents/${documentId}/verification`, payload)
  return data
}

export async function fetchDocumentBlob(documentId, mode = 'preview') {
  const endpoint = mode === 'download' ? 'download' : 'preview'
  const response = await api.get(`/documents/${documentId}/${endpoint}`, {
    responseType: 'blob',
  })
  return response.data
}

export async function listLearnerSignatures(learnerId) {
  const { data } = await api.get(`/learners/${learnerId}/signatures`)
  return data
}

export async function createLearnerSignature(learnerId, payload) {
  const { data } = await api.post(`/learners/${learnerId}/signatures`, payload)
  return data
}

export async function fetchSignatureBlob(signatureId) {
  const response = await api.get(`/signatures/${signatureId}/image`, {
    responseType: 'blob',
  })
  return response.data
}

import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Upload,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '../../components/EmptyState'
import { Modal } from '../../components/Modal'
import { DocumentStatusBadge } from '../../components/StatusBadge'
import { extractApiError } from '../../services/api'
import {
  createLearnerSignature,
  fetchDocumentBlob,
  fetchSignatureBlob,
  listLearnerDocuments,
  listLearnerSignatures,
  replaceLearnerDocument,
  updateDocumentVerification,
  uploadLearnerDocument,
} from '../../services/documents'
import { fetchLearners } from '../../services/learners'
import { formatDateTimeIST, formatLabel } from '../../utils/format'
import { SignaturePad } from './SignaturePad'

const DOC_TYPES = [
  'IDENTITY_PROOF',
  'ADDRESS_PROOF',
  'PHOTOGRAPH',
  'LEARNER_LICENCE',
  'PERMANENT_LICENCE',
  'ENROLLMENT_AGREEMENT',
  'OTHER',
]

const CORE_REQUIRED_TYPES = ['IDENTITY_PROOF', 'ADDRESS_PROOF', 'PHOTOGRAPH']

const DEFAULT_AGREEMENT_TEXT =
  'I confirm that the information and documents provided to FirstGear Driving School (Pune) are accurate to the best of my knowledge, and I agree to follow safety instructions during practical training sessions.'

function SignaturePreview({ signatureId }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let active = true
    let objectUrl = ''
    fetchSignatureBlob(signatureId)
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => {})
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [signatureId])
  if (!url) return <div className="h-14 w-36 animate-pulse rounded bg-slate-100" />
  return <img src={url} alt="Captured electronic signature" className="h-14 w-auto rounded border border-slate-200 bg-white p-1" />
}

export function DocumentsPage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const learnerId = searchParams.get('learner_id') || ''

  const [includeReplaced, setIncludeReplaced] = useState(false)
  const [uploadType, setUploadType] = useState('IDENTITY_PROOF')
  const [uploadExpiry, setUploadExpiry] = useState('')
  const [uploadNotes, setUploadNotes] = useState('')
  const [uploadFile, setUploadFile] = useState(null)
  const [uploadProgress, setUploadProgress] = useState(0)

  const [replaceTarget, setReplaceTarget] = useState(null)
  const [replaceFile, setReplaceFile] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectNotes, setRejectNotes] = useState('')

  const [previewState, setPreviewState] = useState({ open: false, url: '', mime: '', name: '' })

  const [sigDataUrl, setSigDataUrl] = useState('')
  const [sigConsent, setSigConsent] = useState(false)

  const learnersQuery = useQuery({
    queryKey: ['learners', { page: 1, page_size: 100 }],
    queryFn: () => fetchLearners({ page: 1, page_size: 100 }),
  })

  const docsQuery = useQuery({
    queryKey: ['learner-documents', learnerId, includeReplaced],
    queryFn: () => listLearnerDocuments(learnerId, includeReplaced),
    enabled: Boolean(learnerId),
  })

  const signaturesQuery = useQuery({
    queryKey: ['learner-signatures', learnerId],
    queryFn: () => listLearnerSignatures(learnerId),
    enabled: Boolean(learnerId),
  })

  useEffect(() => {
    return () => {
      if (previewState.url) URL.revokeObjectURL(previewState.url)
    }
  }, [previewState.url])

  const uploadMutation = useMutation({
    mutationFn: () =>
      uploadLearnerDocument(
        learnerId,
        { file: uploadFile, documentType: uploadType, expiryDate: uploadExpiry, verificationNotes: uploadNotes },
        (evt) => {
          if (evt.total) setUploadProgress(Math.round((evt.loaded / evt.total) * 100))
        }
      ),
    onSuccess: () => {
      toast.success('Document uploaded securely.')
      setUploadFile(null)
      setUploadNotes('')
      setUploadExpiry('')
      setUploadProgress(0)
      queryClient.invalidateQueries({ queryKey: ['learner-documents', learnerId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
    onError: (err) => {
      setUploadProgress(0)
      toast.error(extractApiError(err, 'Failed to upload document.'))
    },
  })

  const replaceMutation = useMutation({
    mutationFn: () => replaceLearnerDocument(replaceTarget.id, { file: replaceFile }),
    onSuccess: () => {
      toast.success('Document replaced; previous record retained in audit history.')
      setReplaceTarget(null)
      setReplaceFile(null)
      queryClient.invalidateQueries({ queryKey: ['learner-documents', learnerId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to replace document.')),
  })

  const verifyMutation = useMutation({
    mutationFn: ({ docId, status, notes }) =>
      updateDocumentVerification(docId, { verification_status: status, verification_notes: notes || null }),
    onSuccess: () => {
      toast.success('Document verification updated.')
      setRejectTarget(null)
      setRejectNotes('')
      queryClient.invalidateQueries({ queryKey: ['learner-documents', learnerId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to update verification.')),
  })

  const signatureMutation = useMutation({
    mutationFn: () =>
      createLearnerSignature(learnerId, {
        signature_data_url: sigDataUrl,
        agreement_version: 'v1.0',
        agreement_text: DEFAULT_AGREEMENT_TEXT,
        consent_confirmed: sigConsent,
      }),
    onSuccess: () => {
      toast.success('Electronic signature captured and stored.')
      setSigDataUrl('')
      setSigConsent(false)
      queryClient.invalidateQueries({ queryKey: ['learner-signatures', learnerId] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to save signature.')),
  })

  const openPreview = async (doc) => {
    try {
      const blob = await fetchDocumentBlob(doc.id, 'preview')
      const url = URL.createObjectURL(blob)
      setPreviewState({ open: true, url, mime: doc.mime_type, name: doc.original_filename })
    } catch (err) {
      toast.error(extractApiError(err, 'Could not load document preview.'))
    }
  }

  const downloadDoc = async (doc) => {
    try {
      const blob = await fetchDocumentBlob(doc.id, 'download')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = doc.original_filename
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(extractApiError(err, 'Could not download document.'))
    }
  }

  const docs = useMemo(() => docsQuery.data || [], [docsQuery.data])
  const currentVerifiedTypes = useMemo(() => {
    const set = new Set()
    for (const d of docs) {
      if (d.is_current && d.verification_status === 'VERIFIED') set.add(d.document_type)
    }
    return set
  }, [docs])

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Documents &amp; Electronic Signatures</h2>
          <p className="text-sm text-slate-500">
            Reusable learner-level uploads stored privately outside public frontend directories (PDF, JPEG, PNG, max 5 MB).
          </p>
        </div>
        <select
          value={learnerId}
          onChange={(e) => setSearchParams(e.target.value ? { learner_id: e.target.value } : {})}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
        >
          <option value="">Select a learner...</option>
          {(learnersQuery.data?.items || []).map((l) => (
            <option key={l.id} value={l.id}>{l.full_name} ({l.phone})</option>
          ))}
        </select>
      </div>

      {!learnerId ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10">
          <EmptyState
            icon={FileText}
            title="Select a learner"
            description="Choose a learner above to upload, verify, preview, or replace reusable KYC/licence documents and capture electronic signatures."
          />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Completeness strip */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <span className="mr-2 text-xs font-semibold text-slate-600 uppercase">Core Completeness:</span>
            {CORE_REQUIRED_TYPES.map((type) => {
              const verified = currentVerifiedTypes.has(type)
              const uploaded = docs.some((d) => d.is_current && d.document_type === type)
              return (
                <span
                  key={type}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                    verified
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : uploaded
                        ? 'border-amber-200 bg-amber-50 text-amber-700'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  {verified ? <CheckCircle2 className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                  {formatLabel(type)}: {verified ? 'Verified' : uploaded ? 'Uploaded' : 'Missing'}
                </span>
              )
            })}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Upload form */}
            <form
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4"
              onSubmit={(e) => {
                e.preventDefault()
                if (!uploadFile) {
                  toast.error('Please choose a PDF, JPEG, or PNG file.')
                  return
                }
                uploadMutation.mutate()
              }}
            >
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Upload className="h-4 w-4 text-blue-600" /> Upload Document
              </h3>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Document Type</label>
                <select
                  value={uploadType}
                  onChange={(e) => setUploadType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {DOC_TYPES.map((t) => (
                    <option key={t} value={t}>{formatLabel(t)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">File (PDF, JPEG, PNG — max 5 MB)</label>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs file:mr-3 file:rounded file:border-0 file:bg-blue-50 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-blue-700"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Expiry Date (optional)</label>
                <input
                  type="date"
                  value={uploadExpiry}
                  onChange={(e) => setUploadExpiry(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Notes (optional)</label>
                <input
                  type="text"
                  value={uploadNotes}
                  onChange={(e) => setUploadNotes(e.target.value)}
                  placeholder="Optional reference note"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {uploadProgress > 0 && uploadMutation.isPending && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full bg-blue-600 transition-all" style={{ width: `${uploadProgress}%` }} />
                  </div>
                  <p className="text-[11px] text-slate-500">Uploading {uploadProgress}%</p>
                </div>
              )}
              <button
                type="submit"
                disabled={uploadMutation.isPending}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {uploadMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Upload Securely
              </button>
            </form>

            {/* Documents list */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
                <h3 className="text-sm font-semibold text-slate-900">Learner Documents ({docs.length})</h3>
                <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={includeReplaced}
                    onChange={(e) => setIncludeReplaced(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Show replaced history
                </label>
              </div>
              {docsQuery.isLoading ? (
                <div className="flex items-center justify-center py-12 text-sm text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading documents...
                </div>
              ) : docs.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No documents uploaded for this learner yet.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {docs.map((doc) => (
                    <div key={doc.id} className={`p-4 ${!doc.is_current ? 'bg-slate-50/70 opacity-75' : ''}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900">{formatLabel(doc.document_type)}</p>
                            <DocumentStatusBadge status={doc.verification_status} />
                            {!doc.is_current && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                Replaced
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {doc.original_filename} · {(doc.file_size / 1024).toFixed(1)} KB · {formatDateTimeIST(doc.uploaded_at)}
                            {doc.expiry_date && ` · Expires ${doc.expiry_date}`}
                          </p>
                          {doc.verification_notes && (
                            <p className="mt-1 text-xs text-slate-600">Note: {doc.verification_notes}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button type="button" onClick={() => openPreview(doc)} className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                            <Eye className="h-3.5 w-3.5" /> Preview
                          </button>
                          <button type="button" onClick={() => downloadDoc(doc)} className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                            <Download className="h-3.5 w-3.5" /> Download
                          </button>
                          {doc.is_current && doc.verification_status !== 'VERIFIED' && (
                            <button
                              type="button"
                              onClick={() => verifyMutation.mutate({ docId: doc.id, status: 'VERIFIED' })}
                              className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                            </button>
                          )}
                          {doc.is_current && doc.verification_status !== 'REJECTED' && (
                            <button
                              type="button"
                              onClick={() => setRejectTarget(doc)}
                              className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </button>
                          )}
                          {doc.is_current && (
                            <button
                              type="button"
                              onClick={() => setReplaceTarget(doc)}
                              className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                            >
                              <RefreshCw className="h-3.5 w-3.5" /> Replace
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Electronic signature capture */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Electronic Signature Capture</h3>
                <p className="text-xs text-slate-500">
                  Prototype electronic signature capture (not a legally certified digital signature / DSC). Previous agreements are preserved immutably.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                <ShieldAlert className="h-3 w-3" /> Agreement v1.0
              </span>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-3">
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  {DEFAULT_AGREEMENT_TEXT}
                </p>
                <SignaturePad onChange={setSigDataUrl} />
                <label className="flex items-start gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={sigConsent}
                    onChange={(e) => setSigConsent(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>I confirm that the learner has read and agreed to the terms above.</span>
                </label>
                <button
                  type="button"
                  disabled={!sigDataUrl || !sigConsent || signatureMutation.isPending}
                  onClick={() => signatureMutation.mutate()}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {signatureMutation.isPending ? 'Saving...' : 'Save Electronic Signature'}
                </button>
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-600 uppercase">
                  Signed Agreements ({(signaturesQuery.data || []).length})
                </h4>
                {(signaturesQuery.data || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No signatures recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {signaturesQuery.data.map((sig) => (
                      <div key={sig.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                        <div className="text-xs">
                          <p className="font-semibold text-slate-800">Agreement {sig.agreement_version}</p>
                          <p className="text-slate-500">{formatDateTimeIST(sig.signed_at)}</p>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-400">SHA-256: {sig.agreement_hash.slice(0, 16)}…</p>
                        </div>
                        <SignaturePreview signatureId={sig.id} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      <Modal
        open={previewState.open}
        onClose={() => {
          if (previewState.url) URL.revokeObjectURL(previewState.url)
          setPreviewState({ open: false, url: '', mime: '', name: '' })
        }}
        title={previewState.name || 'Document Preview'}
        size="xl"
      >
        {previewState.mime === 'application/pdf' ? (
          <iframe src={previewState.url} title={previewState.name} className="h-[70vh] w-full rounded border border-slate-200" />
        ) : (
          <img src={previewState.url} alt={previewState.name} className="mx-auto max-h-[70vh] rounded border border-slate-200 object-contain" />
        )}
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => { setRejectTarget(null); setRejectNotes('') }}
        title="Reject Document"
        description="Provide a reason so the learner can upload a corrected replacement."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            verifyMutation.mutate({ docId: rejectTarget.id, status: 'REJECTED', notes: rejectNotes })
          }}
        >
          <textarea
            required
            rows={3}
            value={rejectNotes}
            onChange={(e) => setRejectNotes(e.target.value)}
            placeholder="e.g., Image is blurry / expiry date not visible"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={verifyMutation.isPending} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700">
              Confirm Rejection
            </button>
          </div>
        </form>
      </Modal>

      {/* Replace Modal */}
      <Modal
        open={Boolean(replaceTarget)}
        onClose={() => { setReplaceTarget(null); setReplaceFile(null) }}
        title={`Replace ${replaceTarget ? formatLabel(replaceTarget.document_type) : ''}`}
        description="The previous version will remain preserved in audit history."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!replaceFile) return
            replaceMutation.mutate()
          }}
        >
          <input
            type="file"
            required
            accept="application/pdf,image/jpeg,image/png"
            onChange={(e) => setReplaceFile(e.target.files?.[0] || null)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReplaceTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={!replaceFile || replaceMutation.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              {replaceMutation.isPending ? 'Uploading...' : 'Upload Replacement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

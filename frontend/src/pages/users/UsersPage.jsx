import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Link2, Plus, ShieldAlert, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../../components/Modal'
import { extractApiError } from '../../services/api'
import {
  createParentLink,
  createUserAccount,
  getUnlinkedProfiles,
  listParentLinks,
  listUsers,
  resetUserPassword,
  revokeParentLink,
  toggleUserStatus,
} from '../../services/final'
import { fetchInstructors } from '../../services/instructors'
import { fetchLearners } from '../../services/learners'

export function UsersPage() {
  const qc = useQueryClient()
  const [createOpen, setCreateOpen] = useState(false)
  const [resetTarget, setResetTarget] = useState(null)
  const [tempPassword, setTempPassword] = useState('')
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkForm, setLinkForm] = useState({ parent_user_id: '', learner_id: '', relationship_label: 'PARENT' })

  const [form, setForm] = useState({ full_name: '', email: '', password: '', role: 'LEARNER', learner_id: '', instructor_id: '' })

  const usersQuery = useQuery({ queryKey: ['users'], queryFn: () => listUsers() })
  const unlinkedQuery = useQuery({ queryKey: ['unlinked-profiles'], queryFn: getUnlinkedProfiles })
  const linksQuery = useQuery({ queryKey: ['parent-links'], queryFn: listParentLinks })
  const learnersQuery = useQuery({ queryKey: ['learners', { page_size: 100 }], queryFn: () => fetchLearners({ page_size: 100 }) })
  const instructorsQuery = useQuery({ queryKey: ['instructors', { page_size: 100 }], queryFn: () => fetchInstructors({ page_size: 100 }) })

  const inv = () => {
    qc.invalidateQueries({ queryKey: ['users'] })
    qc.invalidateQueries({ queryKey: ['unlinked-profiles'] })
    qc.invalidateQueries({ queryKey: ['parent-links'] })
  }

  const openQuickLink = (role, profile) => {
    const slug = profile.full_name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '')
    setForm({
      full_name: profile.full_name,
      email: profile.email || `${slug}@firstgear.in`,
      password: '',
      role,
      learner_id: role === 'LEARNER' ? profile.id : '',
      instructor_id: role === 'INSTRUCTOR' ? profile.id : '',
    })
    setCreateOpen(true)
  }

  const createMut = useMutation({
    mutationFn: () =>
      createUserAccount({
        full_name: form.full_name,
        email: form.email,
        password: form.password,
        role: form.role,
        learner_id: form.role === 'LEARNER' ? form.learner_id || null : null,
        instructor_id: form.role === 'INSTRUCTOR' ? form.instructor_id || null : null,
        must_change_password: true,
      }),
    onSuccess: () => { toast.success('Account created.'); setCreateOpen(false); setForm({ full_name: '', email: '', password: '', role: 'LEARNER', learner_id: '', instructor_id: '' }); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })

  const toggleMut = useMutation({
    mutationFn: ({ id, is_active }) => toggleUserStatus(id, is_active),
    onSuccess: () => { toast.success('Account status updated.'); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })

  const resetMut = useMutation({
    mutationFn: () => resetUserPassword(resetTarget.id, tempPassword),
    onSuccess: () => { toast.success('Temporary password assigned.'); setResetTarget(null); setTempPassword(''); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })

  const linkMut = useMutation({
    mutationFn: () => createParentLink(linkForm),
    onSuccess: () => { toast.success('Parent linked to learner.'); setLinkOpen(false); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })

  const revokeMut = useMutation({
    mutationFn: revokeParentLink,
    onSuccess: () => { toast.success('Parent access revoked.'); inv() },
    onError: (e) => toast.error(extractApiError(e)),
  })

  const users = usersQuery.data || []
  const learners = learnersQuery.data?.items || []
  const instructors = instructorsQuery.data?.items || instructorsQuery.data || []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">User Accounts &amp; Access</h2>
          <p className="text-sm text-slate-500">Provision Learner, Instructor, and Parent portal logins linked to existing records. Public admin registration is disabled.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setLinkOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Link2 className="h-4 w-4" /> Link Parent
          </button>
          <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700">
            <Plus className="h-4 w-4" /> Create Account
          </button>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{u.full_name}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3"><span className="rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">{u.role}</span></td>
                  <td className="px-4 py-3">{u.is_active ? <span className="text-emerald-700 font-medium">Active</span> : <span className="text-slate-400">Inactive</span>}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <button type="button" onClick={() => setResetTarget(u)} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"><KeyRound className="h-3 w-3" /> Reset PW</button>
                      <button type="button" onClick={() => toggleMut.mutate({ id: u.id, is_active: !u.is_active })} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"><UserX className="h-3 w-3" /> {u.is_active ? 'Disable' : 'Enable'}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Unlinked Existing Profiles ({(unlinkedQuery.data?.learners?.length || 0) + (unlinkedQuery.data?.instructors?.length || 0)})
          </h3>
          <p className="text-xs text-slate-500">Create logins linked directly to existing PostgreSQL records — zero duplicate profiles.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-600 uppercase">Learners without Login ({unlinkedQuery.data?.learners?.length || 0})</p>
            <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {(unlinkedQuery.data?.learners || []).length === 0 ? (
                <p className="p-3 text-xs text-slate-400">All learners have linked logins.</p>
              ) : (
                unlinkedQuery.data.learners.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{l.full_name}</p>
                      <p className="truncate text-slate-500">{l.email || l.phone} · {l.preferred_vehicle}</p>
                    </div>
                    <button type="button" onClick={() => openQuickLink('LEARNER', l)} className="shrink-0 rounded-md bg-blue-50 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-100">
                      Create Login
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-600 uppercase">Instructors without Login ({unlinkedQuery.data?.instructors?.length || 0})</p>
            <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {(unlinkedQuery.data?.instructors || []).length === 0 ? (
                <p className="p-3 text-xs text-slate-400">All instructors have linked logins.</p>
              ) : (
                unlinkedQuery.data.instructors.map((i) => (
                  <div key={i.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{i.full_name}</p>
                      <p className="truncate text-slate-500">{i.vehicle_qualification} · {i.status}</p>
                    </div>
                    <button type="button" onClick={() => openQuickLink('INSTRUCTOR', i)} className="shrink-0 rounded-md bg-indigo-50 px-2.5 py-1 font-medium text-indigo-700 hover:bg-indigo-100">
                      Create Login
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900"><ShieldAlert className="h-4 w-4 text-slate-600" /> Authorized Parent-Learner Links</h3>
        {(linksQuery.data || []).length === 0 ? <p className="text-xs text-slate-500">No parent links configured.</p> : (
          <div className="divide-y divide-slate-100 text-xs">
            {linksQuery.data.map((l) => (
              <div key={l.id} className="flex items-center justify-between py-2.5">
                <span><b>{l.parent_name}</b> → {l.learner_name} ({l.relationship_label}) {!l.is_active && <span className="ml-1 text-red-600">[Revoked]</span>}</span>
                {l.is_active && <button type="button" onClick={() => revokeMut.mutate(l.id)} className="rounded border border-red-200 bg-red-50 px-2 py-1 text-red-700">Revoke</button>}
              </div>
            ))}
          </div>
        )}
      </section>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Portal Login Account">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createMut.mutate() }}>
          <select value={form.role} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="LEARNER">LEARNER</option>
            <option value="INSTRUCTOR">INSTRUCTOR</option>
            <option value="PARENT">PARENT</option>
          </select>
          {form.role === 'LEARNER' && (
            <select required value={form.learner_id} onChange={(e) => {
              const l = learners.find((x) => x.id === e.target.value)
              setForm((p) => ({ ...p, learner_id: e.target.value, full_name: l?.full_name || p.full_name, email: l?.email || p.email }))
            }} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select existing learner *</option>
              {learners.map((l) => <option key={l.id} value={l.id}>{l.full_name} ({l.phone})</option>)}
            </select>
          )}
          {form.role === 'INSTRUCTOR' && (
            <select required value={form.instructor_id} onChange={(e) => {
              const i = instructors.find((x) => x.id === e.target.value)
              setForm((p) => ({ ...p, instructor_id: e.target.value, full_name: i?.full_name || p.full_name }))
            }} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select existing instructor *</option>
              {instructors.map((i) => <option key={i.id} value={i.id}>{i.full_name}</option>)}
            </select>
          )}
          <input required placeholder="Full Name *" value={form.full_name} onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required type="email" placeholder="Login Email *" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required type="password" minLength={8} placeholder="Temporary Password (min 8 chars) *" value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2"><button type="submit" disabled={createMut.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Create</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(resetTarget)} onClose={() => setResetTarget(null)} title={`Reset Password — ${resetTarget?.email || ''}`}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); resetMut.mutate() }}>
          <input required type="password" minLength={8} placeholder="New temporary password (min 8 chars)" value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2"><button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Assign Temp Password</button></div>
        </form>
      </Modal>

      <Modal open={linkOpen} onClose={() => setLinkOpen(false)} title="Authorize Parent-Learner Link">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); linkMut.mutate() }}>
          <select required value={linkForm.parent_user_id} onChange={(e) => setLinkForm((p) => ({ ...p, parent_user_id: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select parent account *</option>
            {users.filter((u) => u.role === 'PARENT').map((u) => <option key={u.id} value={u.id}>{u.full_name} ({u.email})</option>)}
          </select>
          <select required value={linkForm.learner_id} onChange={(e) => setLinkForm((p) => ({ ...p, learner_id: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select learner *</option>
            {learners.map((l) => <option key={l.id} value={l.id}>{l.full_name}</option>)}
          </select>
          <div className="flex justify-end gap-2"><button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Link</button></div>
        </form>
      </Modal>
    </div>
  )
}

import { LessonStats } from './scheduling/Scheduling'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Car,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileBadge2,
  FileText,
  GraduationCap,
  Inbox,
  Loader2,
  MessageSquarePlus,
  Plus,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { EnquiryStatusBadge, LearnerStatusBadge, VehicleBadge } from '../components/StatusBadge'
import { EmptyState } from '../components/EmptyState'
import { extractApiError } from '../services/api'
import { fetchDashboardSummary } from '../services/dashboard'
import { createEnquiry, fetchEnquiries } from '../services/enquiries'
import { createLearner, fetchLearners } from '../services/learners'
import { formatDateIST } from '../utils/format'
import { EnquiryFormModal } from './enquiries/EnquiryFormModal'
import { LearnerFormModal } from './learners/LearnerFormModal'

export function DashboardPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false)
  const [learnerModalOpen, setLearnerModalOpen] = useState(false)

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: fetchDashboardSummary,
  })

  const recentEnquiriesQuery = useQuery({
    queryKey: ['enquiries', { page: 1, page_size: 5 }],
    queryFn: () => fetchEnquiries({ page: 1, page_size: 5 }),
  })

  const recentLearnersQuery = useQuery({
    queryKey: ['learners', { page: 1, page_size: 5 }],
    queryFn: () => fetchLearners({ page: 1, page_size: 5 }),
  })

  const createEnquiryMutation = useMutation({
    mutationFn: (payload) => createEnquiry(payload),
    onSuccess: () => {
      toast.success('Enquiry created successfully.')
      setEnquiryModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['enquiries'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to create enquiry.')),
  })

  const createLearnerMutation = useMutation({
    mutationFn: (payload) => createLearner(payload),
    onSuccess: (learner) => {
      toast.success(`${learner.full_name} registered as a learner.`)
      setLearnerModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['learners'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to register learner.')),
  })

  const summary = summaryQuery.data

  const statCards = [
    {
      label: 'Total Enquiries',
      value: summary?.total_enquiries ?? 0,
      icon: MessageSquarePlus,
      accent: 'text-blue-600 bg-blue-50',
      sub: `${summary?.contacted_enquiries ?? 0} contacted · ${summary?.lost_enquiries ?? 0} lost`,
    },
    {
      label: 'New Enquiries',
      value: summary?.new_enquiries ?? 0,
      icon: Inbox,
      accent: 'text-amber-600 bg-amber-50',
      sub: 'Awaiting first follow-up',
    },
    {
      label: 'Converted Enquiries',
      value: summary?.converted_enquiries ?? 0,
      icon: CheckCircle2,
      accent: 'text-emerald-600 bg-emerald-50',
      sub: 'Successfully enrolled as learners',
    },
    {
      label: 'Total Learners',
      value: summary?.total_learners ?? 0,
      icon: GraduationCap,
      accent: 'text-indigo-600 bg-indigo-50',
      sub: `${summary?.inactive_learners ?? 0} inactive`,
    },
    {
      label: 'Active Learners',
      value: summary?.active_learners ?? 0,
      icon: UserCheck,
      accent: 'text-teal-600 bg-teal-50',
      sub: 'Currently active profiles',
    },
    {
      label: 'Conversion Rate',
      value: `${(summary?.conversion_rate ?? 0).toFixed(1)}%`,
      icon: TrendingUp,
      accent: 'text-sky-600 bg-sky-50',
      sub: 'Converted / total enquiries',
    },
    {
      label: 'Instructors',
      value: summary?.total_instructors ?? 0,
      icon: Users,
      accent: 'text-violet-600 bg-violet-50',
      sub: `${summary?.available_instructors ?? 0} available · ${summary?.on_leave_instructors ?? 0} on leave`,
    },
    {
      label: 'Fleet Vehicles',
      value: summary?.total_vehicles ?? 0,
      icon: Car,
      accent: 'text-cyan-600 bg-cyan-50',
      sub: `${summary?.available_vehicles ?? 0} available · ${summary?.car_count ?? 0} cars, ${summary?.scooter_count ?? 0} scooters`,
    },
    {
      label: 'Active Courses',
      value: summary?.active_courses ?? 0,
      icon: BookOpen,
      accent: 'text-indigo-600 bg-indigo-50',
      sub: 'Open for new enrollments',
    },
    {
      label: 'Enrollments',
      value: summary?.total_enrollments ?? 0,
      icon: ClipboardList,
      accent: 'text-emerald-600 bg-emerald-50',
      sub: `${summary?.active_enrollments ?? 0} active · ${summary?.completed_enrollments ?? 0} completed`,
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header row with quick actions */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Overview</h2>
          <p className="text-sm text-slate-500">
            Live enquiry and learner figures from PostgreSQL.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setEnquiryModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Enquiry
          </button>
          <button
            type="button"
            onClick={() => setLearnerModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <UserPlus className="h-4 w-4" />
            Register Learner
          </button>
        </div>
      </div>

      {/* Error banner */}
      {summaryQuery.isError && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{extractApiError(summaryQuery.error, 'Could not load dashboard metrics.')}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">{card.label}</p>
                  {summaryQuery.isLoading ? (
                    <div className="mt-2 h-8 w-20 animate-pulse rounded bg-slate-200" />
                  ) : (
                    <p className="mt-1.5 text-3xl font-semibold tracking-tight text-slate-900">
                      {card.value}
                    </p>
                  )}
                </div>
                <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${card.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">{card.sub}</p>
            </div>
          )
        })}
      </div>

      <LessonStats />

      {/* Training & Licence live metrics (Round 3) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Training, Compliance &amp; RTO</h3>
            <p className="text-xs text-slate-500">Live progress, document, theory, and licence status from PostgreSQL.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-medium">
            <Link to="/progress" className="text-blue-600 hover:text-blue-700">Progress</Link>
            <span className="text-slate-300">·</span>
            <Link to="/documents" className="text-blue-600 hover:text-blue-700">Documents</Link>
            <span className="text-slate-300">·</span>
            <Link to="/theory" className="text-blue-600 hover:text-blue-700">Theory</Link>
            <span className="text-slate-300">·</span>
            <Link to="/licences" className="text-blue-600 hover:text-blue-700">Licence &amp; RTO</Link>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {[
            { label: 'Completed Lessons', value: summary?.completed_practical_lessons ?? 0, icon: ClipboardCheck, to: '/progress', tone: 'text-emerald-700 bg-emerald-50' },
            { label: 'Assessed Ready', value: summary?.learners_assessed_ready ?? 0, icon: CheckCircle2, to: '/progress', tone: 'text-teal-700 bg-teal-50' },
            { label: 'Needs Practice', value: summary?.learners_needing_practice ?? 0, icon: AlertCircle, to: '/progress', tone: 'text-amber-700 bg-amber-50' },
            { label: 'Pending Docs', value: summary?.pending_document_verifications ?? 0, icon: FileText, to: '/documents', tone: 'text-orange-700 bg-orange-50' },
            { label: 'Theory Attempts', value: summary?.theory_test_attempts ?? 0, icon: ShieldCheck, to: '/theory', tone: 'text-indigo-700 bg-indigo-50' },
            { label: 'LL Expiring (30d)', value: summary?.upcoming_ll_expirations ?? 0, icon: FileBadge2, to: '/licences', tone: 'text-rose-700 bg-rose-50' },
            { label: 'Upcoming RTO Tests', value: summary?.upcoming_rto_tests ?? 0, icon: CalendarClock, to: '/licences', tone: 'text-sky-700 bg-sky-50' },
          ].map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.label}
                to={item.to}
                className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 transition hover:border-blue-200 hover:bg-blue-50/40"
              >
                <div className={`mb-2 inline-flex h-7 w-7 items-center justify-center rounded-md ${item.tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <p className="text-xl font-semibold text-slate-900">
                  {summaryQuery.isLoading ? '—' : item.value}
                </p>
                <p className="text-[11px] font-medium text-slate-500">{item.label}</p>
              </Link>
            )
          })}
        </div>
        {(summary?.driving_tests_passed > 0 || summary?.driving_tests_failed > 0) && (
          <p className="mt-3 text-xs text-slate-500">
            RTO test outcomes: <span className="font-semibold text-emerald-700">{summary.driving_tests_passed} passed</span> ·{' '}
            <span className="font-semibold text-red-700">{summary.driving_tests_failed} failed</span>
          </p>
        )}
      </section>
      {/* Recent lists */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Recent Enquiries */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recent Enquiries</h3>
              <p className="text-xs text-slate-500">Latest customer leads</p>
            </div>
            <Link
              to="/enquiries"
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {recentEnquiriesQuery.isLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading enquiries...
            </div>
          ) : recentEnquiriesQuery.isError ? (
            <div className="px-5 py-8 text-center text-sm text-red-600">
              {extractApiError(recentEnquiriesQuery.error)}
            </div>
          ) : !recentEnquiriesQuery.data || recentEnquiriesQuery.data.items.length === 0 ? (
            <EmptyState
              icon={MessageSquarePlus}
              title="No enquiries yet"
              description="Add your first phone, WhatsApp, or walk-in enquiry to get started."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentEnquiriesQuery.data.items.map((enquiry) => (
                <div
                  key={enquiry.id}
                  onClick={() => navigate('/enquiries')}
                  className="flex cursor-pointer items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {enquiry.full_name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {enquiry.phone} · {formatDateIST(enquiry.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <VehicleBadge vehicle={enquiry.interested_vehicle} />
                    <EnquiryStatusBadge status={enquiry.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Learners */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recent Learners</h3>
              <p className="text-xs text-slate-500">Latest registered learners</p>
            </div>
            <Link
              to="/learners"
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {recentLearnersQuery.isLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading learners...
            </div>
          ) : recentLearnersQuery.isError ? (
            <div className="px-5 py-8 text-center text-sm text-red-600">
              {extractApiError(recentLearnersQuery.error)}
            </div>
          ) : !recentLearnersQuery.data || recentLearnersQuery.data.items.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No learners yet"
              description="Convert an enquiry or register a learner directly."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentLearnersQuery.data.items.map((learner) => (
                <Link
                  key={learner.id}
                  to={`/learners/${learner.id}`}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {learner.full_name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {learner.phone} · {formatDateIST(learner.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <VehicleBadge vehicle={learner.preferred_vehicle} />
                    <LearnerStatusBadge status={learner.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Fleet & Staff quick links */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          to="/instructors"
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/30"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">Manage Instructors</p>
            <p className="text-xs text-slate-500">
              {summary?.available_instructors ?? 0} of {summary?.total_instructors ?? 0} available right now
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-blue-600" />
        </Link>
        <Link
          to="/vehicles"
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/30"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">Manage Fleet Vehicles</p>
            <p className="text-xs text-slate-500">
              {summary?.maintenance_vehicles ?? 0} in maintenance · {summary?.breakdown_vehicles ?? 0} breakdown
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-blue-600" />
        </Link>
      </div>

      <EnquiryFormModal
        open={enquiryModalOpen}
        isSubmitting={createEnquiryMutation.isPending}
        onClose={() => setEnquiryModalOpen(false)}
        onSubmitCreate={(payload) => createEnquiryMutation.mutate(payload)}
        onSubmitUpdate={() => {}}
      />

      <LearnerFormModal
        open={learnerModalOpen}
        isSubmitting={createLearnerMutation.isPending}
        onClose={() => setLearnerModalOpen(false)}
        onSubmitCreate={(payload) => createLearnerMutation.mutate(payload)}
        onSubmitUpdate={() => {}}
      />
    </div>
  )
}

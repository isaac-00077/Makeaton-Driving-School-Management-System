import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  Car,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileBadge2,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react'
import { NotificationBell } from '../components/NotificationBell'
import { useAuth } from '../context/AuthContext'
import { getInitials } from '../utils/format'

const ACTIVE_NAV_ITEMS = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Enquiries', to: '/enquiries', icon: MessageSquarePlus },
  { label: 'Learners', to: '/learners', icon: GraduationCap },
  { label: 'Courses', to: '/courses', icon: BookOpen },
  { label: 'Enrollments', to: '/enrollments', icon: ClipboardList },
  { label: 'Instructors', to: '/instructors', icon: UserCheck },
  { label: 'Vehicles', to: '/vehicles', icon: Car },
  { label: 'Fleet Maintenance', to: '/fleet', icon: Wrench },
  { label: 'Scheduling', to: '/scheduling', icon: CalendarClock },
  { label: 'Lesson Progress', to: '/progress', icon: ClipboardCheck },
  { label: 'Documents', to: '/documents', icon: FileText },
  { label: 'Theory & Mock Tests', to: '/theory', icon: ShieldCheck },
  { label: 'Licence & RTO', to: '/licences', icon: FileBadge2 },
  { label: 'Payments & Billing', to: '/payments', icon: CreditCard },
  { label: 'Instructor Payroll', to: '/payroll', icon: Wallet },
  { label: 'User Accounts', to: '/users', icon: Users },
  { label: 'Reports & Analytics', to: '/analytics', icon: BarChart3 },
  { label: 'Notifications', to: '/notifications', icon: Bell },
]

// All planned modules implemented — no dead placeholder links!
const FUTURE_NAV_ITEMS = []

function getRouteMeta(pathname) {
  if (pathname === '/scheduling') return { title: 'Scheduling', breadcrumbs: [{label:'Dashboard',to:'/'},{label:'Scheduling'}] }
  if (pathname === '/') {
    return {
      title: 'Dashboard',
      breadcrumbs: [{ label: 'Home' }, { label: 'Dashboard' }],
    }
  }
  if (pathname.startsWith('/enquiries')) {
    return {
      title: 'Enquiry Management',
      breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Enquiries' }],
    }
  }
  if (pathname.match(/^\/learners\/[^/]+$/)) {
    return {
      title: 'Learner Profile',
      breadcrumbs: [
        { label: 'Dashboard', to: '/' },
        { label: 'Learners', to: '/learners' },
        { label: 'Profile' },
      ],
    }
  }
  if (pathname.startsWith('/learners')) {
    return {
      title: 'Learner Management',
      breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Learners' }],
    }
  }
  if (pathname.startsWith('/instructors')) {
    return {
      title: 'Instructor Management',
      breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Instructors' }],
    }
  }
  if (pathname.startsWith('/vehicles')) {
    return {
      title: 'Vehicle Management',
      breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Vehicles' }],
    }
  }
  if (pathname.startsWith('/courses')) {
    return {
      title: 'Course Management',
      breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Courses' }],
    }
  }
  if (pathname.match(/^\/enrollments\/[^/]+$/)) {
    return {
      title: 'Enrollment Details',
      breadcrumbs: [
        { label: 'Dashboard', to: '/' },
        { label: 'Enrollments', to: '/enrollments' },
        { label: 'Details' },
      ],
    }
  }
  if (pathname.startsWith('/enrollments')) {
    return {
      title: 'Enrollment Management',
      breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Enrollments' }],
    }
  }
  if (pathname.startsWith('/progress')) {
    return {
      title: 'Lesson Progress & Skills',
      breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Lesson Progress' }],
    }
  }
  if (pathname.startsWith('/documents')) {
    return {
      title: 'Documents & Signatures',
      breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Documents' }],
    }
  }
  if (pathname.startsWith('/theory')) {
    return {
      title: 'Theory & Mock Tests',
      breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Theory & Mock Tests' }],
    }
  }
  if (pathname.match(/^\/licences\/[^/]+$/)) {
    return {
      title: 'Licence Application',
      breadcrumbs: [
        { label: 'Dashboard', to: '/' },
        { label: 'Licence & RTO', to: '/licences' },
        { label: 'Application' },
      ],
    }
  }
  if (pathname.startsWith('/licences')) {
    return {
      title: 'Licence & RTO Management',
      breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Licence & RTO' }],
    }
  }
  if (pathname.startsWith('/payments')) return { title: 'Payments & Billing', breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Payments' }] }
  if (pathname.startsWith('/fleet')) return { title: 'Fleet Maintenance & Expenses', breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Fleet' }] }
  if (pathname.startsWith('/payroll')) return { title: 'Instructor Payroll', breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Payroll' }] }
  if (pathname.startsWith('/users')) return { title: 'User Accounts & Access', breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Users' }] }
  if (pathname.startsWith('/analytics')) return { title: 'Reports & Analytics', breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Analytics' }] }
  if (pathname.startsWith('/notifications')) return { title: 'Notifications & Reminders', breadcrumbs: [{ label: 'Dashboard', to: '/' }, { label: 'Notifications' }] }
  return {
    title: 'FirstGear',
    breadcrumbs: [{ label: 'Dashboard', to: '/' }],
  }
}

export function DashboardLayout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const { title, breadcrumbs } = getRouteMeta(location.pathname)

  const renderSidebarContent = (isMobile = false) => {
    const showLabels = isMobile || !collapsed

    return (
      <div className="flex h-full flex-col bg-[#0b1628] text-slate-200">
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 overflow-hidden"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Car className="h-5 w-5" />
            </div>
            {showLabels && (
              <div className="min-w-0">
                <p className="truncate text-base font-semibold tracking-tight text-white">
                  FirstGear
                </p>
                <p className="truncate text-[11px] font-medium text-slate-400">
                  Pune Driving School
                </p>
              </div>
            )}
          </Link>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {showLabels && (
            <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Operations
            </p>
          )}
          <ul className="space-y-1">
            {ACTIVE_NAV_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.label}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    title={!showLabels ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                      } ${!showLabels ? 'justify-center px-2' : ''}`
                    }
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    {showLabels && <span className="truncate">{item.label}</span>}
                  </NavLink>
                </li>
              )
            })}
          </ul>

          <div className="mt-6 border-t border-slate-800/80 pt-5">
            {showLabels && (
              <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Coming Soon
              </p>
            )}
            <ul className="space-y-1">
              {FUTURE_NAV_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.label}>
                    <div
                      aria-disabled="true"
                      title={`${item.label} (Coming soon)`}
                      className={`flex cursor-not-allowed items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm text-slate-500 select-none ${
                        !showLabels ? 'justify-center px-2' : ''
                      }`}
                    >
                      <span className="flex items-center gap-3 truncate">
                        <Icon className="h-4 w-4 shrink-0" />
                        {showLabels && <span className="truncate">{item.label}</span>}
                      </span>
                      {showLabels && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                          Soon
                        </span>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </nav>

        {/* Admin footer */}
        <div className="border-t border-slate-800/80 p-3">
          {showLabels && user && (
            <div className="mb-2 flex items-center gap-3 rounded-lg bg-slate-900/70 px-3 py-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600/20 text-xs font-semibold text-blue-300 ring-1 ring-blue-500/30">
                {getInitials(user.full_name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white">{user.full_name}</p>
                <p className="truncate text-xs text-slate-400">{user.email}</p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => logout()}
            title={!showLabels ? 'Sign out' : undefined}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white ${
              !showLabels ? 'justify-center px-2' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {showLabels && <span>Sign out</span>}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-5 w-5" />
              ) : (
                <PanelLeftClose className="h-5 w-5" />
              )}
            </button>

            <div className="min-w-0">
              <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-xs text-slate-500 sm:flex">
                {breadcrumbs.map((crumb, index) => (
                  <span key={`${crumb.label}-${index}`} className="flex items-center gap-1">
                    {index > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
                    {crumb.to ? (
                      <Link to={crumb.to} className="hover:text-blue-600">
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="font-medium text-slate-700">{crumb.label}</span>
                    )}
                  </span>
                ))}
              </nav>
              <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />
            {user && (
              <div className="hidden items-center gap-2.5 sm:flex">
                <div className="text-right">
                  <p className="text-xs font-semibold text-slate-900">{user.full_name}</p>
                  <p className="text-[11px] font-medium text-blue-600">{user.role}</p>
                </div>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                  {getInitials(user.full_name)}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

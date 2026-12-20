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

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [{ label: 'Command Centre', to: '/admin', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Customers',
    items: [
      { label: 'Enquiries', to: '/enquiries', icon: MessageSquarePlus },
      { label: 'Learners', to: '/learners', icon: GraduationCap },
    ],
  },
  {
    label: 'Training',
    items: [
      { label: 'Courses', to: '/courses', icon: BookOpen },
      { label: 'Enrollments', to: '/enrollments', icon: ClipboardList },
      { label: 'Scheduling', to: '/scheduling', icon: CalendarClock },
      { label: 'Lesson Progress', to: '/progress', icon: ClipboardCheck },
      { label: 'Theory & Mock Tests', to: '/theory', icon: ShieldCheck },
      { label: 'Documents', to: '/documents', icon: FileText },
      { label: 'Licence & RTO', to: '/licences', icon: FileBadge2 },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Instructors', to: '/instructors', icon: UserCheck },
      { label: 'Vehicles', to: '/vehicles', icon: Car },
      { label: 'Fleet Maintenance', to: '/fleet', icon: Wrench },
    ],
  },
  {
    label: 'Finance',
    items: [
      { label: 'Payments & Billing', to: '/payments', icon: CreditCard },
      { label: 'Instructor Payroll', to: '/payroll', icon: Wallet },
    ],
  },
  {
    label: 'Management',
    items: [
      { label: 'User Accounts', to: '/users', icon: Users },
      { label: 'Reports & Analytics', to: '/analytics', icon: BarChart3 },
      { label: 'Notifications', to: '/notifications', icon: Bell },
    ],
  },
]

function getRouteMeta(pathname) {
  if (pathname === '/' || pathname === '/admin') {
    return { title: 'FirstGear Command Centre', breadcrumbs: [{ label: 'Home' }, { label: 'Command Centre' }] }
  }
  if (pathname.startsWith('/enquiries')) return { title: 'Enquiry Management', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Enquiries' }] }
  if (pathname.match(/^\/learners\/[^/]+$/)) return { title: 'Learner Profile', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Learners', to: '/learners' }, { label: 'Profile' }] }
  if (pathname.startsWith('/learners')) return { title: 'Learner Management', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Learners' }] }
  if (pathname.startsWith('/instructors')) return { title: 'Instructor Management', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Instructors' }] }
  if (pathname.startsWith('/vehicles')) return { title: 'Vehicle Management', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Vehicles' }] }
  if (pathname.startsWith('/fleet')) return { title: 'Fleet Maintenance & Expenses', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Fleet' }] }
  if (pathname.startsWith('/courses')) return { title: 'Course Management', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Courses' }] }
  if (pathname.match(/^\/enrollments\/[^/]+$/)) return { title: 'Enrollment Details', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Enrollments', to: '/enrollments' }, { label: 'Details' }] }
  if (pathname.startsWith('/enrollments')) return { title: 'Enrollment Management', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Enrollments' }] }
  if (pathname.startsWith('/scheduling')) return { title: 'Lesson Scheduling', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Scheduling' }] }
  if (pathname.startsWith('/progress')) return { title: 'Lesson Progress & Skills', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Lesson Progress' }] }
  if (pathname.startsWith('/documents')) return { title: 'Documents & Signatures', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Documents' }] }
  if (pathname.startsWith('/theory')) return { title: 'Theory & Mock Tests', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Theory & Mock Tests' }] }
  if (pathname.match(/^\/licences\/[^/]+$/)) return { title: 'Licence Application', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Licence & RTO', to: '/licences' }, { label: 'Application' }] }
  if (pathname.startsWith('/licences')) return { title: 'Licence & RTO Management', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Licence & RTO' }] }
  if (pathname.startsWith('/payments')) return { title: 'Payments & Billing', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Payments' }] }
  if (pathname.startsWith('/payroll')) return { title: 'Instructor Payroll', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Payroll' }] }
  if (pathname.startsWith('/users')) return { title: 'User Accounts & Access', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Users' }] }
  if (pathname.startsWith('/analytics')) return { title: 'Reports & Analytics', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Analytics' }] }
  if (pathname.startsWith('/notifications')) return { title: 'Notifications & Reminders', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }, { label: 'Notifications' }] }
  return { title: 'FirstGear', breadcrumbs: [{ label: 'Command Centre', to: '/admin' }] }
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
      <div className="flex h-full flex-col border-r border-white/10 bg-[#0A0E17] text-slate-200">
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <Link to="/admin" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F59E0B] text-[#0A0E17] shadow-lg shadow-amber-500/20">
              <Car className="h-5 w-5" />
            </div>
            {showLabels && (
              <div className="min-w-0">
                <p className="font-display truncate text-base font-bold tracking-tight text-white">FirstGear</p>
                <p className="font-mono truncate text-[9px] font-semibold tracking-widest text-[#F59E0B] uppercase">Operations Deck</p>
              </div>
            )}
          </Link>
          {isMobile && (
            <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation menu" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {showLabels && (
                <p className="mb-1.5 px-3 text-[10px] font-semibold tracking-widest text-slate-500 uppercase">
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        onClick={() => setMobileOpen(false)}
                        title={!showLabels ? item.label : undefined}
                        className={({ isActive }) =>
                          `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition ${
                            isActive
                              ? 'bg-[#F59E0B]/15 text-white ring-1 ring-[#F59E0B]/40'
                              : 'text-slate-400 hover:bg-white/5 hover:text-white'
                          } ${!showLabels ? 'justify-center px-2' : ''}`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            {isActive && (
                              <span className="absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r-full bg-[#F59E0B]" />
                            )}
                            <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#F59E0B]' : 'text-slate-400 group-hover:text-white'}`} />
                            {showLabels && <span className="truncate">{item.label}</span>}
                          </>
                        )}
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Admin Footer */}
        <div className="border-t border-white/10 p-3">
          {showLabels && user && (
            <div className="mb-2 flex items-center gap-3 rounded-xl border border-white/10 bg-[#111C2E] px-3 py-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#3478F6]/25 text-xs font-bold text-[#39D5FF] ring-1 ring-[#39D5FF]/30">
                {getInitials(user.full_name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">{user.full_name}</p>
                <p className="truncate text-[10px] text-slate-400">{user.email}</p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => logout()}
            title={!showLabels ? 'Sign out' : undefined}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white ${!showLabels ? 'justify-center px-2' : ''}`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {showLabels && <span>Sign out</span>}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-[#F4F3EF]">
      <aside className={`hidden shrink-0 transition-all duration-200 lg:block ${collapsed ? 'w-[72px]' : 'w-64'}`}>
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-[#07111F]/70 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-64 shadow-2xl">{renderSidebarContent(true)}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E2E0D8] bg-[#F4F3EF]/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open navigation menu" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => setCollapsed((prev) => !prev)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="hidden rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 lg:inline-flex">
              {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
            </button>
            <div className="min-w-0">
              <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-[11px] text-slate-500 sm:flex">
                {breadcrumbs.map((crumb, index) => (
                  <span key={`${crumb.label}-${index}`} className="flex items-center gap-1">
                    {index > 0 && <ChevronRight className="h-3 w-3 text-slate-400" />}
                    {crumb.to ? <Link to={crumb.to} className="hover:text-[#3478F6]">{crumb.label}</Link> : <span className="font-medium text-slate-700">{crumb.label}</span>}
                  </span>
                ))}
              </nav>
              <h1 className="font-display truncate text-base font-bold text-slate-900 sm:text-lg">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/analytics" className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-[#3478F6] hover:text-[#3478F6] md:inline-flex">
              <BarChart3 className="h-3.5 w-3.5" /> Reports
            </Link>
            <NotificationBell />
            {user && (
              <div className="hidden items-center gap-2.5 border-l border-slate-200 pl-3 sm:flex">
                <div className="text-right">
                  <p className="text-xs font-semibold text-slate-900">{user.full_name}</p>
                  <p className="text-[10px] font-bold tracking-wider text-[#3478F6] uppercase">{user.role}</p>
                </div>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#07111F] text-xs font-bold text-[#39D5FF]">
                  {getInitials(user.full_name)}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="fg-workspace mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

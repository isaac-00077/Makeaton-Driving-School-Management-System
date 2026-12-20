import { Scheduling } from './pages/scheduling/Scheduling'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { ProtectedRoute } from './components/ProtectedRoute'
import { RoleRoute } from './components/RoleRoute'
import { AuthProvider } from './context/AuthContext'
import { DashboardLayout } from './layouts/DashboardLayout'
import { DashboardPage } from './pages/Dashboard'
import { AnalyticsPage } from './pages/analytics/AnalyticsPage'
import { CoursesPage } from './pages/courses/CoursesPage'
import { EnquiriesPage } from './pages/enquiries/EnquiriesPage'
import { EnrollmentDetailPage } from './pages/enrollments/EnrollmentDetailPage'
import { EnrollmentsPage } from './pages/enrollments/EnrollmentsPage'
import { FleetPage } from './pages/fleet/FleetPage'
import { InstructorsPage } from './pages/instructors/InstructorsPage'
import { LearnerProfilePage } from './pages/learners/LearnerProfilePage'
import { LearnersPage } from './pages/learners/LearnersPage'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/Login'
import { DocumentsPage } from './pages/documents/DocumentsPage'
import { LicenceDetailPage } from './pages/licences/LicenceDetailPage'
import { LicencesPage } from './pages/licences/LicencesPage'
import { NotificationsPage } from './pages/notifications/NotificationsPage'
import { PaymentsPage } from './pages/payments/PaymentsPage'
import { PayrollPage } from './pages/payroll/PayrollPage'
import { InstructorPortal } from './pages/portals/InstructorPortal'
import { LearnerPortal } from './pages/portals/LearnerPortal'
import { ParentPortal } from './pages/portals/ParentPortal'
import { ProgressPage } from './pages/progress/ProgressPage'
import { TheoryPage } from './pages/theory/TheoryPage'
import { UsersPage } from './pages/users/UsersPage'
import { VehiclesPage } from './pages/vehicles/VehiclesPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public 3D FirstGear City landing page & unified login */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />

            <Route element={<ProtectedRoute />}>
              {/* Role-specific portals */}
              <Route element={<RoleRoute allowedRoles={['LEARNER']} />}>
                <Route path="/portal/learner" element={<LearnerPortal />} />
              </Route>
              <Route element={<RoleRoute allowedRoles={['INSTRUCTOR']} />}>
                <Route path="/portal/instructor" element={<InstructorPortal />} />
              </Route>
              <Route element={<RoleRoute allowedRoles={['PARENT']} />}>
                <Route path="/portal/parent" element={<ParentPortal />} />
              </Route>

              {/* Admin Command Centre & operations */}
              <Route element={<RoleRoute allowedRoles={['ADMIN']} />}>
                <Route element={<DashboardLayout />}>
                  <Route path="/admin" element={<DashboardPage />} />
                  <Route path="/enquiries" element={<EnquiriesPage />} />
                  <Route path="/learners" element={<LearnersPage />} />
                  <Route path="/learners/:learnerId" element={<LearnerProfilePage />} />
                  <Route path="/instructors" element={<InstructorsPage />} />
                  <Route path="/vehicles" element={<VehiclesPage />} />
                  <Route path="/fleet" element={<FleetPage />} />
                  <Route path="/courses" element={<CoursesPage />} />
                  <Route path="/enrollments" element={<EnrollmentsPage />} />
                  <Route path="/enrollments/:enrollmentId" element={<EnrollmentDetailPage />} />
                  <Route path="/scheduling" element={<Scheduling />} />
                  <Route path="/progress" element={<ProgressPage />} />
                  <Route path="/documents" element={<DocumentsPage />} />
                  <Route path="/theory" element={<TheoryPage />} />
                  <Route path="/licences" element={<LicencesPage />} />
                  <Route path="/licences/:applicationId" element={<LicenceDetailPage />} />
                  <Route path="/payments" element={<PaymentsPage />} />
                  <Route path="/payroll" element={<PayrollPage />} />
                  <Route path="/users" element={<UsersPage />} />
                  <Route path="/analytics" element={<AnalyticsPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-right" richColors closeButton />
      </AuthProvider>
    </QueryClientProvider>
  )
}

export default App

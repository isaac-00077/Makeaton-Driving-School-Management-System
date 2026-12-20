import { Scheduling } from './pages/scheduling/Scheduling'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { DashboardLayout } from './layouts/DashboardLayout'
import { DashboardPage } from './pages/Dashboard'
import { CoursesPage } from './pages/courses/CoursesPage'
import { EnquiriesPage } from './pages/enquiries/EnquiriesPage'
import { EnrollmentDetailPage } from './pages/enrollments/EnrollmentDetailPage'
import { EnrollmentsPage } from './pages/enrollments/EnrollmentsPage'
import { InstructorsPage } from './pages/instructors/InstructorsPage'
import { LearnerProfilePage } from './pages/learners/LearnerProfilePage'
import { LearnersPage } from './pages/learners/LearnersPage'
import { LoginPage } from './pages/Login'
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
            <Route path="/login" element={<LoginPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/enquiries" element={<EnquiriesPage />} />
                <Route path="/learners" element={<LearnersPage />} />
                <Route path="/learners/:learnerId" element={<LearnerProfilePage />} />
                <Route path="/instructors" element={<InstructorsPage />} />
                <Route path="/vehicles" element={<VehiclesPage />} />
                <Route path="/courses" element={<CoursesPage />} />
                <Route path="/enrollments" element={<EnrollmentsPage />} />
                <Route path="/enrollments/:enrollmentId" element={<EnrollmentDetailPage />} />
                <Route path="/scheduling" element={<Scheduling />} />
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

import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function RoleRoute({ allowedRoles }) {
  const { user, isAuthenticated, isLoading } = useAuth()
  if (isLoading) return null
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />
  if (!allowedRoles.includes(user.role)) {
    if (user.role === 'LEARNER') return <Navigate to="/portal/learner" replace />
    if (user.role === 'INSTRUCTOR') return <Navigate to="/portal/instructor" replace />
    if (user.role === 'PARENT') return <Navigate to="/portal/parent" replace />
    return <Navigate to="/admin" replace />
  }
  return <Outlet />
}

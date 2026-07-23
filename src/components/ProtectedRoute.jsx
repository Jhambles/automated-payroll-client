import { Navigate } from 'react-router-dom'
import { isLoggedIn, getUser } from '../services/authService'

export default function ProtectedRoute({ children, roles }) {
  if (!isLoggedIn()) return <Navigate to="/login" replace />

  const role = getUser()?.systemRole
  if (roles && !roles.includes(role)) {
    return <Navigate to="/unauthorized" replace />
  }

  return children
}
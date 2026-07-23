import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute    from './components/ProtectedRoute'
import Login             from './pages/auth/Login'
import Unauthorized      from './pages/auth/Unauthorized'
import Dashboard         from './pages/dashboard/Dashboard'
import EmployeeList      from './pages/employees/EmployeeList'
import DepartmentList    from './pages/departments/DepartmentList'
import PositionList      from './pages/positions/PositionList'
import AttendanceList    from './pages/attendance/AttendanceList'
import PayrollList       from './pages/payroll/PayrollList'
import PayslipPage       from './pages/payroll/PayslipPage'
import Reports           from './pages/reports/Reports'
import UserManagement    from './pages/usermanagement/UserManagement'
import SystemConfig      from './pages/settings/SettingsList'
import MyProfile         from './pages/profile/MyProfile'
import AuditLog          from './pages/audit/AuditLog'

const ADMIN      = ['SUPER_ADMIN', 'CLERK']
const OPERATIONS = ['SUPER_ADMIN', 'CLERK', 'SITE_ADMIN']
const ALL        = ['SUPER_ADMIN', 'CLERK', 'SITE_ADMIN', 'EMPLOYEE']
const SA_ONLY    = ['SUPER_ADMIN']

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login"        element={<Login />} />
        <Route path="/unauthorized" element={<Unauthorized />} />
        <Route path="/"             element={<Navigate to="/login" replace />} />

        <Route path="/dashboard"      element={<ProtectedRoute roles={ALL}><Dashboard /></ProtectedRoute>} />
        <Route path="/employees"      element={<ProtectedRoute roles={ADMIN}><EmployeeList /></ProtectedRoute>} />
        <Route path="/departments"    element={<ProtectedRoute roles={ADMIN}><DepartmentList /></ProtectedRoute>} />
        <Route path="/positions"      element={<ProtectedRoute roles={ADMIN}><PositionList /></ProtectedRoute>} />
        <Route path="/attendance"     element={<ProtectedRoute roles={OPERATIONS}><AttendanceList /></ProtectedRoute>} />
        <Route path="/payroll"        element={<ProtectedRoute roles={OPERATIONS}><PayrollList /></ProtectedRoute>} />
        <Route path="/payroll/payslip/:employeeId"
                                      element={<ProtectedRoute roles={OPERATIONS}><PayslipPage /></ProtectedRoute>} />
        <Route path="/reports"        element={<ProtectedRoute roles={OPERATIONS}><Reports /></ProtectedRoute>} />
        <Route path="/usermanagement" element={<ProtectedRoute roles={SA_ONLY}><UserManagement /></ProtectedRoute>} />
        <Route path="/settings"       element={<ProtectedRoute roles={SA_ONLY}><SystemConfig /></ProtectedRoute>} />
        <Route path="/audit-log"      element={<ProtectedRoute roles={SA_ONLY}><AuditLog /></ProtectedRoute>} />
        <Route path="/my-profile"     element={<ProtectedRoute roles={ALL}><MyProfile /></ProtectedRoute>} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
import { NavLink, useNavigate } from 'react-router-dom'
import { logout } from '../services/authService'
import { isSuperAdmin, isSuperAdminOrClerk, isClerkOrAbove } from '../utils/roleUtils'

const getLinks = () => {
  const links = [
    { to: '/dashboard',      icon: 'bi-speedometer2',   label: 'Dashboard',       show: true },
    { to: '/departments',    icon: 'bi-building',        label: 'Department',      show: isSuperAdminOrClerk() }, // ← was isAdminOrAbove()
    { to: '/positions',      icon: 'bi-briefcase',       label: 'Position',        show: isSuperAdminOrClerk() }, // ← was isAdminOrAbove()
    { to: '/employees',      icon: 'bi-people',          label: 'Employees',       show: isSuperAdminOrClerk() }, // ← was isAdminOrAbove()
    { to: '/attendance',     icon: 'bi-calendar-check',  label: 'Attendance',      show: isClerkOrAbove() },
    { to: '/payroll',        icon: 'bi-cash-stack',      label: 'Payroll',         show: isClerkOrAbove() },
    { to: '/reports',        icon: 'bi-bar-chart',       label: 'Reports',         show: isClerkOrAbove() },
    { to: '/usermanagement', icon: 'bi-person-gear',     label: 'User Management', show: isSuperAdmin() },
    { to: '/settings',       icon: 'bi-gear',            label: 'Settings',        show: isSuperAdmin() },
    { to: '/audit-log',      icon: 'bi-shield-check',    label: 'Audit Log',       show: isSuperAdmin() },
    { to: '/my-profile',     icon: 'bi-person-circle',   label: 'My Profile',      show: true },
  ]
  return links.filter(l => l.show)
}

export default function Sidebar({ collapsed, onToggle }) {
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <aside
      style={{ width: collapsed ? 64 : 240, minHeight: '100vh' }}
      className="bg-white border-r border-gray-200 shadow-sm fixed top-0 left-0 flex flex-col z-50 transition-all duration-300 overflow-hidden">

      <div className="flex items-center border-b border-gray-100 py-4 px-3 justify-between">
        <div className={`flex items-center gap-2 overflow-hidden transition-all duration-300 ${collapsed ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shadow shrink-0">
            <i className="bi bi-coin text-white text-base"></i>
          </div>
          <span className="font-bold text-blue-600 text-sm whitespace-nowrap">Payroll System</span>
        </div>

        <button
          onClick={onToggle}
          className="text-gray-400 hover:text-blue-600 transition-colors p-1 rounded-lg hover:bg-gray-100 shrink-0"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          <i className="bi bi-list text-xl"></i>
        </button>
      </div>

      <nav className="flex flex-col gap-1 flex-1 p-2 mt-2">
        {getLinks().map(link => (
          <NavLink
            key={link.to}
            to={link.to}
            title={collapsed ? link.label : undefined}
            className={({ isActive }) =>
              `flex items-center rounded-lg text-sm font-medium transition-all duration-200
              ${collapsed ? 'justify-center px-2 py-3' : 'gap-3 px-4 py-3'}
              ${isActive
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-100 hover:text-blue-600'}`
            }>
            <i className={`bi ${link.icon} text-lg shrink-0`}></i>
            {!collapsed && <span className="whitespace-nowrap">{link.label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="p-2 mb-2">
        <button
          onClick={handleLogout}
          title={collapsed ? 'Logout' : undefined}
          className={`flex items-center rounded-lg text-sm font-medium text-red-500 hover:bg-red-50 transition-all w-full
            ${collapsed ? 'justify-center px-2 py-3' : 'gap-3 px-4 py-3'}`}>
          <i className="bi bi-box-arrow-right text-lg shrink-0"></i>
          {!collapsed && <span className="whitespace-nowrap">Logout</span>}
        </button>
      </div>
    </aside>
  )
}
import { getUser } from '../services/authService'

export const getRole = () => getUser()?.systemRole

export const isSuperAdmin = () => getRole() === 'SUPER_ADMIN'
export const isSiteAdmin  = () => getRole() === 'SITE_ADMIN'
export const isClerk      = () => getRole() === 'CLERK'
export const isEmployee   = () => getRole() === 'EMPLOYEE'

export const isAdminOrAbove  = () => ['SUPER_ADMIN', 'SITE_ADMIN', 'CLERK'].includes(getRole())
export const isClerkOrAbove  = () => ['SUPER_ADMIN', 'SITE_ADMIN', 'CLERK', 'EMPLOYEE'].includes(getRole())

// New: matches backend's Roles.AdminAndAbove ("SUPER_ADMIN,CLERK") exactly —
// SITE_ADMIN is deliberately excluded, since Department/Position/Employees
// controllers reject SITE_ADMIN with 403.
export const isSuperAdminOrClerk = () => ['SUPER_ADMIN', 'CLERK'].includes(getRole())
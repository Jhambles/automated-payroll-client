import axios from 'axios'
const BASE = '/api/payroll'

export const getPayrollEmployees = (weekStart, weekEnd) => {
  const params = new URLSearchParams()
  if (weekStart && weekEnd) {
    params.set('weekStart', weekStart)
    params.set('weekEnd', weekEnd)
  }
  const qs = params.toString()
  return axios.get(`${BASE}/employees${qs ? `?${qs}` : ''}`)
}

export const generatePayroll = (ids, weekStart, weekEnd) =>
  axios.post(`${BASE}/generate`, { employeeIds: ids, weekStart, weekEnd })

export const approvePayroll = (ids, weekStart, weekEnd) =>
  axios.post(`${BASE}/approve`, { employeeIds: ids, weekStart, weekEnd })

export const getPayslip = (empId, ws, we) =>
  axios.get(`${BASE}/payslip/${empId}?weekStart=${ws}&weekEnd=${we}`)

export const savePayslip = (empId, data) => axios.post(`${BASE}/payslip/${empId}/save`, data)

// SuperAdmin only. reason is required by the backend when deleting an
// already-APPROVED payroll; optional for GENERATED.
export const deletePayroll = (payrollId, reason) =>
  axios.delete(`${BASE}/${payrollId}`, { data: { reason } })
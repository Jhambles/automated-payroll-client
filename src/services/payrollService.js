import axios from 'axios'
const BASE = '/api/payroll'
export const getPayrollEmployees = ()           => axios.get(`${BASE}/employees`)
export const generatePayroll     = (ids)        => axios.post(`${BASE}/generate`,   { employeeIds: ids })
export const approvePayroll      = (ids)        => axios.post(`${BASE}/approve`,    { employeeIds: ids })
export const getPayslip          = (empId, ws, we) =>
  axios.get(`${BASE}/payslip/${empId}?weekStart=${ws}&weekEnd=${we}`)
export const savePayslip         = (empId, data)=> axios.post(`${BASE}/payslip/${empId}/save`, data)
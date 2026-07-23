import axios from 'axios'

const BASE = '/api/reports'

function buildQuery(from, to, departmentIds = [], positionIds = []) {
  const params = new URLSearchParams({ from, to })
  departmentIds.forEach(id => params.append('departmentIds', id))
  positionIds.forEach(id => params.append('positionIds', id))
  return params.toString()
}

export const getPayrollSummary = (from, to, departmentIds = [], positionIds = []) =>
  axios.get(`${BASE}/payroll-summary?${buildQuery(from, to, departmentIds, positionIds)}`)

export const getPayrollTotals = (from, to, departmentIds = [], positionIds = []) =>
  axios.get(`${BASE}/payroll-summary/totals?${buildQuery(from, to, departmentIds, positionIds)}`)

export const getAttendanceSummary = (from, to, departmentIds = [], positionIds = []) =>
  axios.get(`${BASE}/attendance-summary?${buildQuery(from, to, departmentIds, positionIds)}`)
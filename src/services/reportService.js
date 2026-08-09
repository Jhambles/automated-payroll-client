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

// Combined attendance + payroll row per employee for the Payroll tab.
// includeStatuses filters which attendance statuses count toward No. Days.
export const getCombinedSummary = (from, to, departmentIds = [], positionIds = [], includeStatuses = []) => {
  const params = new URLSearchParams({ from, to })
  departmentIds.forEach(id => params.append('departmentIds', id))
  positionIds.forEach(id => params.append('positionIds', id))
  includeStatuses.forEach(s => params.append('includeStatuses', s))
  return axios.get(`${BASE}/combined-summary?${params.toString()}`)
}

export const getAttendanceSummary = (from, to, departmentIds = [], positionIds = []) =>
  axios.get(`${BASE}/attendance-summary?${buildQuery(from, to, departmentIds, positionIds)}`)
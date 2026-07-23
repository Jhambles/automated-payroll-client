import axios from 'axios'

const BASE = '/api/audit-logs'

export const getAuditLogs    = (params) => axios.get(BASE, { params })
export const getAuditActions = ()        => axios.get(`${BASE}/actions`)
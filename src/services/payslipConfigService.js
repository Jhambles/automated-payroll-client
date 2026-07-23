import axios from 'axios'
const BASE = '/api/payslip-config'

export const getAllConfigs       = ()       => axios.get(BASE)
export const getConfigByPosition = (posId) => axios.get(`${BASE}/position/${posId}`)

// `data` shape: { positionIds, earningIds, deductionIds, payPeriodType, departmentId }
export const saveConfig          = (data)  => axios.post(BASE, data)
export const deleteConfig        = (id)    => axios.delete(`${BASE}/${id}`)
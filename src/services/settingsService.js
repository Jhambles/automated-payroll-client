import axios from 'axios'
const BASE = '/api/settings'
export const getAllSettings    = ()       => axios.get(BASE)
export const getEarnings       = ()       => axios.get(`${BASE}/earnings`)
export const getDeductions     = ()       => axios.get(`${BASE}/deductions`)
export const createSetting     = (data)   => axios.post(BASE, data)
export const updateSetting     = (id, d)  => axios.put(`${BASE}/${id}`, d)
export const deleteSetting     = (id)     => axios.delete(`${BASE}/${id}`)
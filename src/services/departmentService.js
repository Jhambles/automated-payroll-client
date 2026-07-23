import axios from 'axios'

const BASE = '/api/departments'

export const getDepartments  = ()              => axios.get(BASE)
export const getDepartment   = (id)            => axios.get(`${BASE}/${id}`)
export const createDepartment = (data)         => axios.post(BASE, data)
export const updateDepartment = (id, data)     => axios.put(`${BASE}/${id}`, data)
export const deleteDepartment = (id, force)    => axios.delete(`${BASE}/${id}?force=${force}`)
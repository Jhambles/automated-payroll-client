import axios from 'axios'

const BASE = '/api/employees'

const clean = (data) => ({
  ...data,
  positionId: data.positionId === '' ? null : data.positionId,
})

export const getEmployees   = ()           => axios.get(BASE)
export const getEmployee    = (id)         => axios.get(`${BASE}/${id}`)
export const createEmployee = (data)       => axios.post(BASE, clean(data))
export const updateEmployee = (id, data)   => axios.put(`${BASE}/${id}`, clean(data))
export const deleteEmployee = (id)         => axios.delete(`${BASE}/${id}`)
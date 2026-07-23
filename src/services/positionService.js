import axios from 'axios'

const BASE = '/api/positions'

export const getPositions          = ()       => axios.get(BASE)
export const getPositionsByDept    = (deptId) => axios.get(`${BASE}/by-department/${deptId}`)
export const getPosition           = (id)     => axios.get(`${BASE}/${id}`)
export const createPosition        = (data)   => axios.post(BASE, data)
export const updatePosition        = (id, data) => axios.put(`${BASE}/${id}`, data)
export const deletePosition        = (id)     => axios.delete(`${BASE}/${id}`)
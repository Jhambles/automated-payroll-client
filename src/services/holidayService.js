import axios from 'axios'

const BASE = '/api/holidays'

export const getHolidays            = ()       => axios.get(BASE)
export const getHolidayEarnings     = ()       => axios.get(`${BASE}/earnings`)
export const createHoliday          = (data)   => axios.post(BASE, data)
export const updateHoliday          = (id, d)  => axios.put(`${BASE}/${id}`, d)
export const deleteHoliday          = (id)     => axios.delete(`${BASE}/${id}`)
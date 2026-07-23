import axios from 'axios'

const BASE = '/api/auth'

export const login  = (data) => axios.post(`${BASE}/login`, data)
export const logout = ()     => {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
}

export const getToken = ()   => localStorage.getItem('token')
export const getUser  = ()   => JSON.parse(localStorage.getItem('user') || 'null')
export const isLoggedIn = () => !!getToken()
export const changePassword = (data) => axios.post('/api/auth/change-password', data)
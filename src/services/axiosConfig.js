import axios from 'axios'
import { getToken, logout } from './authService'

// Central base URL — set VITE_API_BASE_URL in .env for prod builds;
// empty string means relative/same-origin, which works with Vite's dev proxy locally.
axios.defaults.baseURL = import.meta.env.VITE_API_BASE_URL || ''

axios.interceptors.request.use(config => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

axios.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) {
      logout()
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)
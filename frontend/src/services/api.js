import axios from 'axios'

const baseURL = import.meta.env.DEV ? '/api' : import.meta.env.VITE_API_URL

const api = axios.create({
  baseURL
})

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) {
      localStorage.removeItem('token')
      localStorage.removeItem('nomeUsuario')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api
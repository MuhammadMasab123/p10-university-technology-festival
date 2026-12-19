import axios from 'axios';

const isLocal = window.location.hostname === 'localhost';
const fallbackApiUrl = isLocal
  ? 'http://localhost:5000/api'
  : 'https://p10-university-technology-festival.vercel.app/api';

// Ignore a localhost VITE_API_URL on the deployed site (stale Vercel env var);
// it would send every visitor's browser to their own machine.
const envApiUrl = import.meta.env.VITE_API_URL;
const baseURL = envApiUrl && (isLocal || !envApiUrl.includes('localhost'))
  ? envApiUrl
  : fallbackApiUrl;

const api = axios.create({ baseURL });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('p10_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function apiError(error) {
  return error.response?.data?.message || error.message || 'Something went wrong';
}

export default api;

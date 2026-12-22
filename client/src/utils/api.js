import axios from 'axios';

const instance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

// Send active UI language to backend for localized API errors & notifications
instance.interceptors.request.use((config) => {
  const lang = localStorage.getItem('lang') === 'id' ? 'id' : 'en';
  config.headers = config.headers || {};
  config.headers['Accept-Language'] = lang;
  return config;
});

// Auto-logout when an authenticated request fails due to expired/missing JWT
instance.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const msg = error.response?.data?.message || '';
    const hadAuth = Boolean(error.config?.headers?.Authorization);

    if (
      hadAuth &&
      (status === 401 ||
        (status === 403 &&
          (msg === 'Token kadaluarsa' || msg === 'Session expired')))
    ) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.dispatchEvent(new CustomEvent('taskflow:unauthorized'));
    }
    return Promise.reject(error);
  }
);

// Base64url-safe JWT payload decoder
export function decodeJwt(token) {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

export default instance;

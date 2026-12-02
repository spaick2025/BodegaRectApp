// src/services/api.js
import axios from 'axios';

const API_ORIGIN = 'http://127.0.0.1:8000';

const api = axios.create({
  baseURL: `${API_ORIGIN}/api/bodega/`,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const getAccessToken = () => localStorage.getItem('bodega_access_token');
export const getRefreshToken = () => localStorage.getItem('bodega_refresh_token');

export const setTokens = ({ access, refresh }) => {
  if (access) localStorage.setItem('bodega_access_token', access);
  if (refresh) localStorage.setItem('bodega_refresh_token', refresh);
};

export const clearTokens = () => {
  localStorage.removeItem('bodega_access_token');
  localStorage.removeItem('bodega_refresh_token');
};

api.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/token/')
    ) {
      const refreshToken = getRefreshToken();
      if (!refreshToken) {
        clearTokens();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((newToken) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const res = await axios.post(`${API_ORIGIN}/api/token/refresh/`, {
          refresh: refreshToken,
        });
        const newAccess = res.data.access;
        setTokens({ access: newAccess });
        processQueue(null, newAccess);
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        clearTokens();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export async function loginUsuario(username, password) {
  const res = await axios.post(`${API_ORIGIN}/api/token/`, {
    username: username.trim(),
    password,
  });
  setTokens(res.data);
  const me = await api.get('me/');
  return me.data;
}

export async function obtenerUsuarioActual() {
  const res = await api.get('me/');
  return res.data;
}

export function logoutUsuario() {
  clearTokens();
}

export default api;
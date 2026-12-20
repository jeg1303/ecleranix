import axios from 'axios';

const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE || '/api' });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('wrp_token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response && err.response.status === 401) {
      localStorage.removeItem('wrp_token');
      localStorage.removeItem('wrp_user');
      if (!location.pathname.endsWith('/login')) location.assign('/');
    }
    return Promise.reject(err);
  }
);

export function errMsg(e) {
  return (e.response && e.response.data && e.response.data.error) || e.message || 'Request failed';
}

export function downloadFile(url, fallbackName) {
  return api
    .get(url, { responseType: 'blob' })
    .then((res) => {
      const cd = res.headers['content-disposition'] || '';
      const m = /filename="?([^";]+)"?/.exec(cd);
      const name = m ? m[1] : fallbackName;
      const blob = new Blob([res.data]);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(a.href);
    });
}

export default api;

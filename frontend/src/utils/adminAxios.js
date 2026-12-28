import axios from 'axios';

export const API = '/api/v1';

/** Fired when the server refuses an action because of the admin's role */
export const ADMIN_ACCESS_DENIED_EVENT = 'admin-access-denied';

export const adminAxios = axios.create();
adminAxios.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
adminAxios.interceptors.response.use(
  (res) => res,
  async (err) => {
    const status = err.response?.status;
    let body = err.response?.data;
    // File downloads receive the error as a Blob too
    if (body instanceof Blob) {
      try {
        body = JSON.parse(await body.text());
        err.response.data = body;
      } catch (_) { /* not JSON */ }
    }
    if (status === 403 && ['PERMISSION_DENIED', 'PASSWORD_CHANGE_REQUIRED'].includes(body?.error_code)) {
      // The login is still valid, only this action is not allowed
      window.dispatchEvent(new CustomEvent(ADMIN_ACCESS_DENIED_EVENT, { detail: body.message }));
    } else if (status === 401 || status === 403) {
      localStorage.removeItem('admin_token');
      window.location.href = '/';
    }
    return Promise.reject(err);
  }
);

/** Download a file from an admin endpoint (a plain link cannot send the login token) */
export async function downloadAdminFile(path, filename) {
  try {
    const res = await adminAxios.get(`${API}${path}`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    if (err.response?.status !== 403) alert(err.response?.data?.message || 'Download failed');
  }
}

const API_BASE = '/api/v1';

export function getAdminToken() {
  return localStorage.getItem('chatstore_access_token') || '';
}

export function setAdminTokens({ access, refresh }) {
  if (access) localStorage.setItem('chatstore_access_token', access);
  if (refresh) localStorage.setItem('chatstore_refresh_token', refresh);
}

export function clearAdminTokens() {
  localStorage.removeItem('chatstore_access_token');
  localStorage.removeItem('chatstore_refresh_token');
}

export async function apiRequest(path, { method = 'GET', body, auth = false, isFormData = false } = {}) {
  const headers = {};
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = getAdminToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }

  if (!res.ok) {
    const message =
      data?.detail ||
      (typeof data === 'object' && data ? Object.values(data).flat().join(' ') : null) ||
      `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}


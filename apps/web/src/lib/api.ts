const API_BASE = '/api/v1';

let accessToken: string | null = localStorage.getItem('parrot_token');

export function setToken(token: string | null) {
  accessToken = token;
  if (token) localStorage.setItem('parrot_token', token);
  else localStorage.removeItem('parrot_token');
}

export function getToken() { return accessToken; }

async function refresh(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' });
    if (!res.ok) return false;
    const body = await res.json();
    if (body?.data?.accessToken) { setToken(body.data.accessToken); return true; }
    return false;
  } catch { return false; }
}

export async function api<T = any>(path: string, options: RequestInit & { json?: unknown; retry?: boolean } = {}): Promise<T> {
  const { json, retry, ...rest } = options;
  const headers: Record<string, string> = { ...(rest.headers as Record<string, string> | undefined) };
  if (json !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;
  const method = rest.method ?? (json !== undefined ? 'POST' : 'GET');
  const requestBody = json !== undefined ? JSON.stringify(json) : rest.body;
  const init: RequestInit = { ...rest, method, headers, credentials: 'include' };
  if (requestBody !== undefined && method !== 'GET' && method !== 'HEAD') init.body = requestBody;
  let res = await fetch(`${API_BASE}${path}`, init);
  if (res.status === 401 && retry !== false) {
    const ok = await refresh();
    if (ok) {
      headers['Authorization'] = `Bearer ${accessToken}`;
      res = await fetch(`${API_BASE}${path}`, init);
    }
  }
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!res.ok || body?.success === false) {
    throw new Error(body?.error?.message || `Request failed (${res.status})`);
  }
  return body?.data as T;
}

export async function apiBlob(path: string): Promise<Blob> {
  const headers: Record<string, string> = {};
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;
  let res = await fetch(`${API_BASE}${path}`, { headers, credentials: 'include' });
  if (res.status === 401) {
    const ok = await refresh();
    if (ok) { headers['Authorization'] = `Bearer ${accessToken}`; res = await fetch(`${API_BASE}${path}`, { headers, credentials: 'include' }); }
  }
  if (!res.ok) throw new Error('Download failed');
  return res.blob();
}

export async function uploadFile(path: string, form: FormData): Promise<any> {
  const headers: Record<string, string> = {};
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;
  const res = await fetch(`${API_BASE}${path}`, { method: 'POST', headers, credentials: 'include', body: form });
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.success === false) throw new Error(body?.error?.message || 'Upload failed');
  return body.data;
}

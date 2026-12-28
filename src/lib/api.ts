export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');
const TOKEN_KEY = 'novix.token';
import { isWakeStatus, serverStatus } from './server-status';

const WAKE_RETRY_MS = 90_000; // keep retrying page loads this long while the server wakes up
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

export const tokenStore = {
  get: () => (typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => window.localStorage.setItem(TOKEN_KEY, t),
  clear: () => window.localStorage.removeItem(TOKEN_KEY),
};

type Opts = { method?: string; json?: unknown; form?: FormData; signal?: AbortSignal };

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opts.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.json); }
  if (opts.form) body = opts.form;
  const method = opts.method || (body ? 'POST' : 'GET');
  let res: Response;
  // file uploads are slow by nature: don't treat them as the server waking up
  const id = opts.form ? 0 : serverStatus.start();
  const began = Date.now();
  try {
    for (let attempt = 0; ; attempt++) {
      // GET requests are safe to repeat: while the server is waking up, retry instead of failing
      const canRetry = method === 'GET' && Date.now() - began < WAKE_RETRY_MS && !opts.signal?.aborted;
      try {
        res = await fetch(`${API_URL}/api${path}`, { method, headers, body, signal: opts.signal });
      } catch {
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (!canRetry || offline) throw new ApiError(0, 'Cannot reach the server. Check your internet connection.', 'NETWORK');
        await sleep(Math.min(1500 * (attempt + 1), 5000));
        continue;
      }
      if (isWakeStatus(res.status) && canRetry) { await sleep(Math.min(1500 * (attempt + 1), 5000)); continue; }
      break;
    }
  } finally {
    serverStatus.end(id);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new ApiError(res.status, data?.error?.message || 'Something went wrong', data?.error?.code);
    if (typeof window !== 'undefined') {
      if (res.status === 401) window.dispatchEvent(new Event('novix:unauthorized'));
      else if (res.status === 403 && data?.error?.code === 'DISABLED' && !path.startsWith('/auth/login')) window.dispatchEvent(new CustomEvent('novix:unauthorized', { detail: err.message }));
    }
    throw err;
  }
  return data as T;
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

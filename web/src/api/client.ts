import { joinApiUrl } from '../lib/apiUrl';

export const API_BASE = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '');
// Free Render instances can take up to 60 seconds to wake up.
const REQUEST_TIMEOUT_MS = 75_000;

async function parseError(res: Response): Promise<string> {
  const text = await res.text().catch(() => '');
  return text || res.statusText;
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const res = await fetch(`${API_BASE}${path}`, { ...init, signal });
  if (!res.ok) throw new Error(`API ${res.status}: ${await parseError(res)}`);
  return res.json() as Promise<T>;
}

export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  return request<T>(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
}

export async function apiPostJson<T>(path: string, body: any, init?: RequestInit): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    body: JSON.stringify(body),
  });
}

export async function apiPostRaw<T>(
  path: string,
  body: ArrayBuffer | Uint8Array | Blob,
  contentType: string,
  init?: RequestInit
): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    ...init,
    headers: {
      'Content-Type': contentType,
      ...(init?.headers ?? {}),
    },
    body: body as any,
  });
}

export function resolveApiUrl(url: string): string {
  return joinApiUrl(API_BASE, url);
}

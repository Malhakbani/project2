import { cookies } from 'next/headers';

export const API_URL = process.env.API_URL ?? 'http://localhost:3000/api/v1';

export const ACCESS_COOKIE = 'majlis_admin_access';
export const REFRESH_COOKIE = 'majlis_admin_refresh';

export interface ApiErrorShape {
  code: string;
  message: string;
  messageAr: string;
  messageEn: string;
  details?: Record<string, unknown>;
}

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly payload: ApiErrorShape) {
    super(payload.message);
  }
}

/**
 * Server-side API client. The access token lives in an httpOnly cookie, so it
 * never reaches the browser: every admin request is proxied through a server
 * component or a server action.
 */
export async function api<T>(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  headers.set('Accept-Language', 'ar');

  if (init.auth !== false) {
    const token = (await cookies()).get(ACCESS_COOKIE)?.value;
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_URL}${path}`, { ...init, headers, cache: 'no-store' });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;

  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? {
      code: 'network.error',
      message: res.statusText,
      messageAr: 'تعذّر الاتصال بالخادم',
      messageEn: res.statusText,
    });
  }
  return body as T;
}

export const get = <T>(path: string) => api<T>(path);
export const post = <T>(path: string, body?: unknown) =>
  api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
export const patch = <T>(path: string, body?: unknown) =>
  api<T>(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) });
export const del = <T>(path: string) => api<T>(path, { method: 'DELETE' });

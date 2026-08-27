'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ACCESS_COOKIE, API_URL, REFRESH_COOKIE } from '@/lib/api';

export interface LoginState {
  step: 'email' | 'code';
  email?: string;
  error?: string;
}

async function callApi(path: string, body: unknown) {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept-Language': 'ar' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const payload = await res.json().catch(() => null);
  return { ok: res.ok, payload };
}

/** Step 1 — send the one-time code to the staff member's email. */
export async function requestCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  if (!email) return { step: 'email', error: 'أدخل البريد الإلكتروني' };

  const { ok, payload } = await callApi('/auth/otp/request', { email, language: 'ar' });
  if (!ok) return { step: 'email', email, error: payload?.error?.messageAr ?? 'تعذّر إرسال الرمز' };
  return { step: 'code', email };
}

/**
 * Step 2 — exchange the code for tokens. Admin panel access is checked here so
 * a non-staff account never reaches the dashboard shell.
 */
export async function verifyCode(prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? prev.email ?? '');
  const code = String(formData.get('code') ?? '').trim();
  if (code.length !== 6) return { step: 'code', email, error: 'الرمز مكوّن من ٦ أرقام' };

  const { ok, payload } = await callApi('/auth/otp/verify', { email, code });
  if (!ok) return { step: 'code', email, error: payload?.error?.messageAr ?? 'رمز غير صحيح' };

  const session = await fetch(`${API_URL}/admin/me`, {
    headers: { Authorization: `Bearer ${payload.accessToken}` },
    cache: 'no-store',
  });
  if (!session.ok) {
    return { step: 'email', email, error: 'هذا الحساب لا يملك صلاحية الدخول إلى منصة الإدارة' };
  }

  const jar = await cookies();
  const secure = process.env.NODE_ENV === 'production';
  jar.set(ACCESS_COOKIE, payload.accessToken, {
    httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: payload.expiresIn,
  });
  jar.set(REFRESH_COOKIE, payload.refreshToken, {
    httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 60 * 60 * 24 * 30,
  });
  redirect('/dashboard');
}

export async function signOut() {
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  redirect('/login');
}

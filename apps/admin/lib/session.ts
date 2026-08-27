import { redirect } from 'next/navigation';
import { get, ApiError } from './api';
import type { AdminPermission, AdminSession } from './types';

/** Loads the signed-in admin, bouncing to /login when the session is gone. */
export async function requireSession(): Promise<AdminSession> {
  try {
    return await get<AdminSession>('/admin/me');
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      redirect('/login');
    }
    throw error;
  }
}

export const can = (session: AdminSession, permission: AdminPermission) =>
  session.permissions.includes(permission);

/** Guards a page behind a permission; renders nothing rather than half a page. */
export async function requirePermission(permission: AdminPermission): Promise<AdminSession> {
  const session = await requireSession();
  if (!can(session, permission)) redirect('/dashboard?denied=' + encodeURIComponent(permission));
  return session;
}

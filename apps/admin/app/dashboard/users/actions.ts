'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, patch, post } from '@/lib/api';

export interface ActionResult { error?: string; ok?: boolean }

async function run(work: () => Promise<unknown>, path: string): Promise<ActionResult> {
  try {
    await work();
    revalidatePath(path);
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.payload.messageAr };
    throw error;
  }
}

/** Suspend / ban / reinstate — recorded in the moderation audit log by the API. */
export async function setUserStatus(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const userId = String(formData.get('userId'));
  const status = String(formData.get('status'));
  const reason = String(formData.get('reason') ?? '');
  const durationDays = Number(formData.get('durationDays') ?? 0);

  return run(() => patch(`/admin/users/${userId}/status`, {
    status,
    reason: reason || undefined,
    durationDays: status === 'suspended' ? durationDays || 7 : undefined,
  }), `/dashboard/users/${userId}`);
}

export async function grantUsernameCredit(
  _prev: ActionResult, formData: FormData,
): Promise<ActionResult> {
  const userId = String(formData.get('userId'));
  return run(() => post(`/admin/users/${userId}/entitlements`, {
    type: 'username_change',
    note: String(formData.get('note') ?? 'منح من فريق الدعم'),
  }), `/dashboard/users/${userId}`);
}

export async function grantBadge(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const userId = String(formData.get('userId'));
  return run(() => post(`/admin/users/${userId}/badges`, {
    badgeId: String(formData.get('badgeId')),
  }), `/dashboard/users/${userId}`);
}

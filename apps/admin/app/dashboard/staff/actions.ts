'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, del, get, post } from '@/lib/api';
import type { Paged, AdminUser } from '@/lib/types';

export interface ActionResult { error?: string; ok?: boolean }

const wrap = async (work: () => Promise<unknown>): Promise<ActionResult> => {
  try {
    await work();
    revalidatePath('/dashboard/staff');
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.payload.messageAr };
    throw error;
  }
};

/** Grants a platform role by username, so nobody has to paste a user id. */
export async function grantRole(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const username = String(formData.get('username') ?? '').trim().toLowerCase();
  const role = String(formData.get('role'));

  const matches = await get<Paged<AdminUser>>(`/admin/users?q=${encodeURIComponent(username)}&limit=5`);
  const user = matches.items.find((candidate) => candidate.username.toLowerCase() === username);
  if (!user) return { error: 'لم يُعثر على مستخدم بهذا الاسم' };

  return wrap(() => post('/admin/staff', { userId: user.id, role }));
}

export async function revokeRole(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  return wrap(() => del(
    `/admin/staff/${String(formData.get('userId'))}/${String(formData.get('role'))}`,
  ));
}

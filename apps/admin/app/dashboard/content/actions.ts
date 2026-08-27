'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, post } from '@/lib/api';

export interface ActionResult { error?: string; ok?: boolean }

/** Platform-level removal/restore; the API records the audit row and notifies. */
export async function moderateContent(
  _prev: ActionResult, formData: FormData,
): Promise<ActionResult> {
  const mode = String(formData.get('mode')); // remove | restore
  try {
    await post(`/admin/content/${mode}`, {
      targetType: String(formData.get('targetType')),
      targetId: String(formData.get('targetId')),
      reason: String(formData.get('reason') ?? '') || undefined,
    });
    revalidatePath('/dashboard/content');
    revalidatePath('/dashboard/reports');
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.payload.messageAr };
    throw error;
  }
}

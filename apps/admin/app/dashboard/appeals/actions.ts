'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, post } from '@/lib/api';

export interface ActionResult { error?: string; ok?: boolean }

/** Platform admins have the final say on escalated appeals (spec §4.6). */
export async function decideAppeal(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await post(`/appeals/${String(formData.get('appealId'))}/decide`, {
      status: String(formData.get('status')),
      note: String(formData.get('note') ?? '') || undefined,
    });
    revalidatePath('/dashboard/appeals');
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.payload.messageAr };
    throw error;
  }
}

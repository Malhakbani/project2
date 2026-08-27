'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, post } from '@/lib/api';

export interface ActionResult { error?: string; ok?: boolean }

export async function createBadge(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await post('/admin/badges', {
      key: String(formData.get('key')).trim(),
      nameAr: String(formData.get('nameAr')).trim(),
      nameEn: String(formData.get('nameEn')).trim(),
      kind: String(formData.get('kind')),
      descriptionAr: String(formData.get('descriptionAr') ?? '') || undefined,
      iconRef: String(formData.get('iconRef') ?? '') || undefined,
    });
    revalidatePath('/dashboard/badges');
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.payload.messageAr };
    throw error;
  }
}

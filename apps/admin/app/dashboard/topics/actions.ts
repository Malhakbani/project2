'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, patch, post } from '@/lib/api';

export interface ActionResult { error?: string; ok?: boolean }

const wrap = async (work: () => Promise<unknown>): Promise<ActionResult> => {
  try {
    await work();
    revalidatePath('/dashboard/topics');
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.payload.messageAr };
    throw error;
  }
};

export async function createTopic(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parentTopicId = String(formData.get('parentTopicId') ?? '');
  return wrap(() => post('/admin/topics', {
    slug: String(formData.get('slug')).trim().toLowerCase(),
    nameAr: String(formData.get('nameAr')).trim(),
    nameEn: String(formData.get('nameEn')).trim(),
    descriptionAr: String(formData.get('descriptionAr') ?? '') || undefined,
    descriptionEn: String(formData.get('descriptionEn') ?? '') || undefined,
    parentTopicId: parentTopicId || undefined,
    interests: String(formData.get('interests') ?? '')
      .split(',').map((s) => s.trim()).filter(Boolean),
  }));
}

export async function setTopicStatus(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  return wrap(() => patch(`/admin/topics/${String(formData.get('topicId'))}`, {
    status: String(formData.get('status')),
  }));
}

'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, post } from '@/lib/api';

export interface ActionResult { error?: string; ok?: boolean }

const wrap = async (work: () => Promise<unknown>): Promise<ActionResult> => {
  try {
    await work();
    revalidatePath('/dashboard/reports');
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.payload.messageAr };
    throw error;
  }
};

/**
 * Acts on a report: remove the content, or walk the escalation ladder against
 * its author. The API resolves the linked report in the same transaction.
 */
export async function actOnReport(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const action = String(formData.get('action'));
  const reportId = String(formData.get('reportId'));
  const reason = String(formData.get('reason') ?? '') || undefined;

  if (action === 'dismiss') {
    return wrap(() => post(`/moderation/reports/${reportId}/resolve`, {
      status: 'dismissed', note: reason,
    }));
  }

  const targetsUser = ['warn', 'suspend_user', 'ban_user'].includes(action);
  return wrap(() => post('/moderation/actions', {
    action,
    // Warnings and sanctions still reference the reported item; the API resolves
    // its author, so a moderator never has to look up a user id by hand.
    targetType: String(formData.get('targetType')),
    targetId: String(formData.get('targetId')),
    reportId,
    reason,
    durationDays: targetsUser && action === 'suspend_user'
      ? Number(formData.get('durationDays') ?? 7)
      : undefined,
  }));
}

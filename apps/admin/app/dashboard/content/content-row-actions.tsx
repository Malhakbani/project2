'use client';

import { useActionState } from 'react';
import { SubmitButton } from '@/components/submit-button';
import { moderateContent, type ActionResult } from './actions';

export function ContentRowActions({
  targetType, targetId, status,
}: { targetType: 'post' | 'comment'; targetId: string; status: string }) {
  const [state, action] = useActionState(moderateContent, {} as ActionResult);
  const removing = status !== 'removed';

  return (
    <form action={action} className="inline">
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="targetId" value={targetId} />
      <input type="hidden" name="mode" value={removing ? 'remove' : 'restore'} />
      {removing && (
        <input name="reason" placeholder="سبب الإزالة" style={{ width: 180 }} />
      )}
      <SubmitButton
        className={removing ? 'danger' : ''}
        confirm={removing ? 'إزالة هذا المحتوى من المنصة؟' : 'استعادة هذا المحتوى؟'}
      >
        {removing ? 'إزالة' : 'استعادة'}
      </SubmitButton>
      {state.error && <span className="badge danger">{state.error}</span>}
    </form>
  );
}

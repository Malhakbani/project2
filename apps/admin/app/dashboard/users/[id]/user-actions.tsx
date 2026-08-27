'use client';

import { useActionState, useState } from 'react';
import { SubmitButton } from '@/components/submit-button';
import { grantBadge, grantUsernameCredit, setUserStatus, type ActionResult } from '../actions';
import type { Badge } from '@/lib/types';

const initial: ActionResult = {};

export function UserActions({
  userId, status, badges, canManageUsers, canManageBadges,
}: {
  userId: string;
  status: string;
  badges: Badge[];
  canManageUsers: boolean;
  canManageBadges: boolean;
}) {
  const [statusState, statusAction] = useActionState(setUserStatus, initial);
  const [creditState, creditAction] = useActionState(grantUsernameCredit, initial);
  const [badgeState, badgeAction] = useActionState(grantBadge, initial);
  const [nextStatus, setNextStatus] = useState(status === 'active' ? 'suspended' : 'active');

  const error = statusState.error ?? creditState.error ?? badgeState.error;

  return (
    <div className="stack">
      {error && <div className="alert error">{error}</div>}

      {canManageUsers && (
        <div className="card">
          <h2>إجراء على الحساب</h2>
          <form action={statusAction} style={{ marginTop: 12 }}>
            <input type="hidden" name="userId" value={userId} />
            <div className="field">
              <label htmlFor="status">الحالة الجديدة</label>
              <select id="status" name="status" value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value)}>
                <option value="active">إعادة تفعيل</option>
                <option value="suspended">إيقاف مؤقت</option>
                <option value="banned">حظر دائم</option>
              </select>
            </div>
            {nextStatus === 'suspended' && (
              <div className="field">
                <label htmlFor="durationDays">مدة الإيقاف (أيام)</label>
                <input id="durationDays" name="durationDays" type="number" min={1} max={365}
                  defaultValue={7} />
              </div>
            )}
            <div className="field">
              <label htmlFor="reason">السبب (يظهر في سجل الإشراف)</label>
              <textarea id="reason" name="reason" rows={2} />
            </div>
            <SubmitButton className={nextStatus === 'banned' ? 'danger' : 'primary'}
              confirm="هل أنت متأكد من تنفيذ هذا الإجراء؟">
              تنفيذ
            </SubmitButton>
          </form>
        </div>
      )}

      {canManageUsers && (
        <div className="card">
          <h2>منح رصيد تغيير اسم</h2>
          <p className="muted">يُستخدم عندما يتعذّر على المستخدم إتمام الشراء داخل التطبيق.</p>
          <form action={creditAction} className="row" style={{ marginTop: 12 }}>
            <input type="hidden" name="userId" value={userId} />
            <div style={{ flex: 1 }}>
              <label htmlFor="note">ملاحظة</label>
              <input id="note" name="note" defaultValue="منح من فريق الدعم" />
            </div>
            <SubmitButton>منح</SubmitButton>
          </form>
        </div>
      )}

      {canManageBadges && badges.length > 0 && (
        <div className="card">
          <h2>منح شارة</h2>
          <form action={badgeAction} className="row" style={{ marginTop: 12 }}>
            <input type="hidden" name="userId" value={userId} />
            <div style={{ flex: 1 }}>
              <label htmlFor="badgeId">الشارة</label>
              <select id="badgeId" name="badgeId">
                {badges.map((badge) => (
                  <option key={badge.id} value={badge.id}>
                    {badge.nameAr} — {badge.kind === 'trust' ? 'شارة ثقة' : 'شارة تجميلية'}
                  </option>
                ))}
              </select>
            </div>
            <SubmitButton>منح</SubmitButton>
          </form>
        </div>
      )}
    </div>
  );
}

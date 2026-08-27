'use client';

import { useActionState } from 'react';
import { SubmitButton } from '@/components/submit-button';
import { ROLE_LABELS } from '@/lib/format';
import { grantRole, revokeRole, type ActionResult } from './actions';

export function GrantRoleForm({ roles }: { roles: string[] }) {
  const [state, action] = useActionState(grantRole, {} as ActionResult);

  return (
    <div className="card">
      <h2>منح دور</h2>
      <p className="muted">تُمنح الأدوار باسم المستخدم داخل التطبيق، وكل دور يحمل صلاحياته المحددة.</p>
      {state.error && <div className="alert error" style={{ marginTop: 12 }}>{state.error}</div>}
      {state.ok && <div className="alert info" style={{ marginTop: 12 }}>تم منح الدور</div>}

      <form action={action} className="row" style={{ marginTop: 12 }}>
        <div style={{ flex: '2 1 200px' }}>
          <label htmlFor="username">اسم المستخدم</label>
          <input id="username" name="username" dir="ltr" required placeholder="quiet_falcon_204" />
        </div>
        <div style={{ flex: '1 1 180px' }}>
          <label htmlFor="role">الدور</label>
          <select id="role" name="role">
            {roles.map((role) => (
              <option key={role} value={role}>{ROLE_LABELS[role] ?? role}</option>
            ))}
          </select>
        </div>
        <SubmitButton className="primary">منح</SubmitButton>
      </form>
    </div>
  );
}

export function RevokeRoleForm({ userId, role }: { userId: string; role: string }) {
  const [state, action] = useActionState(revokeRole, {} as ActionResult);

  return (
    <form action={action} className="inline">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="role" value={role} />
      <SubmitButton className="link" confirm={`سحب دور ${ROLE_LABELS[role] ?? role}؟`}>سحب</SubmitButton>
      {state.error && <span className="badge danger">{state.error}</span>}
    </form>
  );
}

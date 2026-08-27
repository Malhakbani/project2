'use client';

import { useActionState } from 'react';
import { ACTION_LABELS, formatDate, STATUS_LABELS } from '@/lib/format';
import type { Appeal } from '@/lib/types';
import { decideAppeal, type ActionResult } from './actions';

function DecisionButton({
  value, className, children,
}: { value: string; className: string; children: React.ReactNode }) {
  return (
    <button type="submit" name="status" value={value} className={className}>
      {children}
    </button>
  );
}

export function AppealCard({ appeal }: { appeal: Appeal }) {
  const [state, action] = useActionState(decideAppeal, {} as ActionResult);

  return (
    <div className="card">
      <div className="inline" style={{ justifyContent: 'space-between' }}>
        <div className="inline">
          <span className={appeal.escalated ? 'badge warn' : 'badge'}>
            {STATUS_LABELS[appeal.status] ?? appeal.status}
          </span>
          {appeal.action && (
            <span className="badge danger">
              {ACTION_LABELS[appeal.action.action] ?? appeal.action.action}
            </span>
          )}
        </div>
        <span className="muted">{formatDate(appeal.createdAt)}</span>
      </div>

      <p style={{ marginTop: 12 }}>{appeal.message}</p>
      {appeal.action?.reason && (
        <p className="muted">سبب الإجراء الأصلي: {appeal.action.reason}</p>
      )}

      {state.error && <div className="alert error">{state.error}</div>}

      <form action={action} className="row" style={{ marginTop: 12 }}>
        <input type="hidden" name="appealId" value={appeal.id} />
        <div style={{ flex: '2 1 240px' }}>
          <label htmlFor={`note-${appeal.id}`}>ملاحظة القرار (تُرسل للمستخدم)</label>
          <input id={`note-${appeal.id}`} name="note" />
        </div>
        {/* The clicked button supplies `status`, so one form covers both outcomes. */}
        <DecisionButton value="upheld" className="primary">تأييد الإجراء</DecisionButton>
        <DecisionButton value="overturned" className="danger">إلغاء الإجراء واستعادة المحتوى</DecisionButton>
      </form>
    </div>
  );
}

'use client';

import { useActionState, useState } from 'react';
import { SubmitButton } from '@/components/submit-button';
import { REASON_LABELS, STATUS_LABELS } from '@/lib/format';
import type { Report } from '@/lib/types';
import { actOnReport, type ActionResult } from './actions';

const ACTIONS = [
  { value: 'remove_content', label: 'إزالة المحتوى' },
  { value: 'warn', label: 'تحذير الكاتب' },
  { value: 'suspend_user', label: 'إيقاف مؤقت' },
  { value: 'ban_user', label: 'حظر دائم' },
  { value: 'dismiss', label: 'رفض البلاغ' },
];

export function ReportCard({ report, suggestion }: { report: Report; suggestion?: string }) {
  const [state, action] = useActionState(actOnReport, {} as ActionResult);
  const [choice, setChoice] = useState(suggestion ?? 'remove_content');
  const preview = report.preview as Record<string, string> | null;

  return (
    <div className="card">
      <div className="inline" style={{ justifyContent: 'space-between' }}>
        <div className="inline">
          <span className="badge danger">{REASON_LABELS[report.reason] ?? report.reason}</span>
          <span className="badge">{report.targetType === 'post' ? 'منشور'
            : report.targetType === 'comment' ? 'تعليق' : 'مستخدم'}</span>
          <span className="badge">{STATUS_LABELS[report.status] ?? report.status}</span>
        </div>
        {suggestion && (
          <span className="muted">المقترح حسب سلّم التصعيد: {
            ACTIONS.find((a) => a.value === suggestion)?.label ?? suggestion
          }</span>
        )}
      </div>

      {preview && (
        <div style={{ marginTop: 12 }}>
          {preview.title && <strong>{preview.title}</strong>}
          <div className="truncate">{preview.content ?? preview.username}</div>
        </div>
      )}

      {report.details && (
        <p className="muted" style={{ marginTop: 8 }}>ملاحظة المبلّغ: {report.details}</p>
      )}

      {state.error && <div className="alert error" style={{ marginTop: 12 }}>{state.error}</div>}

      <form action={action} className="row" style={{ marginTop: 16 }}>
        <input type="hidden" name="reportId" value={report.id} />
        <input type="hidden" name="targetType" value={report.targetType} />
        <input type="hidden" name="targetId" value={report.targetId} />
        <div style={{ flex: '1 1 180px' }}>
          <label htmlFor={`action-${report.id}`}>الإجراء</label>
          <select id={`action-${report.id}`} name="action" value={choice}
            onChange={(event) => setChoice(event.target.value)}>
            {ACTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        {choice === 'suspend_user' && (
          <div style={{ flex: '0 1 120px' }}>
            <label htmlFor={`days-${report.id}`}>المدة (أيام)</label>
            <input id={`days-${report.id}`} name="durationDays" type="number" min={1} max={365}
              defaultValue={7} />
          </div>
        )}
        <div style={{ flex: '2 1 220px' }}>
          <label htmlFor={`reason-${report.id}`}>السبب</label>
          <input id={`reason-${report.id}`} name="reason" placeholder="مخالف لسياسة المحتوى" />
        </div>
        <SubmitButton className="primary" confirm="تنفيذ هذا الإجراء؟">تنفيذ</SubmitButton>
      </form>
    </div>
  );
}

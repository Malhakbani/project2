import { get } from '@/lib/api';
import { formatNumber, REASON_LABELS } from '@/lib/format';
import { requirePermission } from '@/lib/session';
import type { Paged, Report } from '@/lib/types';
import { ReportCard } from './report-card';

interface Suggestion { next: string; priorSanctions: number }

export default async function ReportsPage({
  searchParams,
}: { searchParams: Promise<{ status?: string; reason?: string }> }) {
  await requirePermission('report.read');
  const params = await searchParams;

  const query = new URLSearchParams({ limit: '25', offset: '0' });
  query.set('status', params.status ?? 'pending');
  if (params.reason) query.set('reason', params.reason);

  const reports = await get<Paged<Report>>(`/admin/reports?${query}`);

  // The ladder's next rung per reported author, so moderators act consistently.
  const suggestions = new Map<string, string>();
  await Promise.all([...new Set(reports.items.map((r) => r.targetUserId).filter(Boolean))]
    .map(async (userId) => {
      const suggestion = await get<Suggestion>(`/admin/users/${userId}/moderation-history`)
        .catch(() => null);
      if (suggestion) suggestions.set(userId as string, suggestion.next);
    }));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>طابور البلاغات</h1>
          <p>{formatNumber(reports.total)} بلاغ في هذه الحالة</p>
        </div>
      </div>

      <form className="card row" style={{ marginBottom: 16 }}>
        <div style={{ flex: '1 1 160px' }}>
          <label htmlFor="status">الحالة</label>
          <select id="status" name="status" defaultValue={params.status ?? 'pending'}>
            <option value="pending">قيد الانتظار</option>
            <option value="actioned">تم اتخاذ إجراء</option>
            <option value="dismissed">مرفوض</option>
          </select>
        </div>
        <div style={{ flex: '1 1 200px' }}>
          <label htmlFor="reason">السبب</label>
          <select id="reason" name="reason" defaultValue={params.reason ?? ''}>
            <option value="">الكل</option>
            {Object.entries(REASON_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <button className="primary" type="submit">تطبيق</button>
      </form>

      <div className="stack">
        {reports.items.map((report) => (
          <ReportCard key={report.id} report={report}
            suggestion={report.targetUserId ? suggestions.get(report.targetUserId) : undefined} />
        ))}
        {!reports.items.length && <div className="card empty">لا توجد بلاغات في هذه الحالة</div>}
      </div>
    </>
  );
}

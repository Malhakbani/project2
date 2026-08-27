import Link from 'next/link';
import { get } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { can, requireSession } from '@/lib/session';
import type { Metrics } from '@/lib/types';

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card stat">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

export default async function DashboardPage({
  searchParams,
}: { searchParams: Promise<{ denied?: string }> }) {
  const session = await requireSession();
  const { denied } = await searchParams;
  const metrics = can(session, 'metrics.read')
    ? await get<Metrics>('/admin/metrics')
    : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>لوحة المؤشرات</h1>
          <p>ملخّص حالة المنصة اليوم</p>
        </div>
      </div>

      {denied && (
        <div className="alert error">لا تملك صلاحية الوصول إلى هذه الصفحة ({denied})</div>
      )}

      {!metrics ? (
        <div className="card empty">دورك الحالي لا يشمل عرض المؤشرات.</div>
      ) : (
        <div className="stack">
          <div className="grid cols-4">
            <Stat label="المستخدمون" value={formatNumber(metrics.users.total)}
              sub={`+${formatNumber(metrics.users.newThisWeek)} هذا الأسبوع`} />
            <Stat label="المنشورات" value={formatNumber(metrics.content.posts)}
              sub={`${formatNumber(metrics.content.postsToday)} خلال ٢٤ ساعة`} />
            <Stat label="التعليقات" value={formatNumber(metrics.content.comments)}
              sub={`${formatNumber(metrics.content.commentsToday)} خلال ٢٤ ساعة`} />
            <Stat label="بلاغات قيد الانتظار" value={formatNumber(metrics.trustAndSafety.pendingReports)}
              sub={`${formatNumber(metrics.trustAndSafety.openAppeals)} اعتراض مفتوح`} />
          </div>

          <div className="grid cols-2">
            <div className="card">
              <h2>حالة الحسابات</h2>
              <table style={{ minWidth: 0, marginTop: 12 }}>
                <tbody>
                  <tr><td>حسابات موقوفة مؤقتًا</td>
                    <td className="numeric">{formatNumber(metrics.users.suspended)}</td></tr>
                  <tr><td>حسابات محظورة</td>
                    <td className="numeric">{formatNumber(metrics.users.banned)}</td></tr>
                </tbody>
              </table>
            </div>

            <div className="card">
              <h2>إجراءات سريعة</h2>
              <div className="stack" style={{ marginTop: 12 }}>
                {can(session, 'report.read') && (
                  <Link className="nav-link" href="/dashboard/reports">مراجعة طابور البلاغات</Link>
                )}
                {can(session, 'appeal.decide') && (
                  <Link className="nav-link" href="/dashboard/appeals">النظر في الاعتراضات المصعّدة</Link>
                )}
                {can(session, 'topic.manage') && (
                  <Link className="nav-link" href="/dashboard/topics">إدارة المواضيع والمواضيع الفرعية</Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

import Link from 'next/link';
import { get } from '@/lib/api';
import { ACTION_LABELS, formatDate, formatNumber, ROLE_LABELS, STATUS_LABELS } from '@/lib/format';
import { can, requirePermission } from '@/lib/session';
import type { AdminUser, Badge } from '@/lib/types';
import { UserActions } from './user-actions';

interface HistoryResponse {
  actions: Array<{
    id: string; action: string; reason: string | null; createdAt: string;
    targetType: string; durationDays: number | null; reversed: boolean;
  }>;
  next: string;
  priorSanctions: number;
}

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requirePermission('user.read');
  const { id } = await params;

  const [user, history, badges] = await Promise.all([
    get<AdminUser>(`/admin/users/${id}`),
    get<HistoryResponse>(`/admin/users/${id}/moderation-history`),
    can(session, 'badge.manage')
      ? get<{ items: Badge[] }>('/admin/badges').then((r) => r.items)
      : Promise.resolve([] as Badge[]),
  ]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 dir="ltr">{user.username}</h1>
          <p>
            <span className={user.status === 'active' ? 'badge ok' : 'badge danger'}>
              {STATUS_LABELS[user.status] ?? user.status}
            </span>
            {user.suspendedUntil && <> · حتى {formatDate(user.suspendedUntil)}</>}
          </p>
        </div>
        <Link className="nav-link" href="/dashboard/users">رجوع للقائمة</Link>
      </div>

      <div className="grid cols-2">
        <div className="stack">
          <div className="card">
            <h2>بيانات الحساب</h2>
            <table style={{ minWidth: 0, marginTop: 12 }}>
              <tbody>
                <tr><td>البريد الإلكتروني</td><td dir="ltr">{user.email ?? '—'}</td></tr>
                <tr><td>لغة الواجهة</td><td>{user.languagePref === 'ar' ? 'العربية' : 'الإنجليزية'}</td></tr>
                <tr><td>تاريخ الانضمام</td><td>{formatDate(user.createdAt)}</td></tr>
                <tr><td>آخر نشاط</td><td>{formatDate(user.lastActiveAt)}</td></tr>
                <tr><td>نقاط المنشورات / التعليقات</td>
                  <td className="numeric">{formatNumber(user.postKarma)} / {formatNumber(user.commentKarma)}</td></tr>
                <tr><td>عدد المنشورات / التعليقات</td>
                  <td className="numeric">
                    {formatNumber(user.counts?.posts)} / {formatNumber(user.counts?.comments)}
                  </td></tr>
                <tr><td>مرات تغيير الاسم</td>
                  <td className="numeric">{formatNumber(user.usernameChangeCount)}</td></tr>
                <tr><td>أدوار الإدارة</td>
                  <td>{user.adminRoles?.length
                    ? user.adminRoles.map((r) => ROLE_LABELS[r] ?? r).join('، ')
                    : '—'}</td></tr>
              </tbody>
            </table>
          </div>

          <div className="card">
            <h2>سجل الإشراف</h2>
            <p className="muted">
              الإجراء التالي في سلّم التصعيد: <strong>{ACTION_LABELS[history.next] ?? history.next}</strong>
              {' '}({formatNumber(history.priorSanctions)} عقوبة سابقة)
            </p>
            {history.actions.length ? (
              <table style={{ minWidth: 0, marginTop: 12 }}>
                <tbody>
                  {history.actions.map((action) => (
                    <tr key={action.id}>
                      <td>
                        {ACTION_LABELS[action.action] ?? action.action}
                        {action.durationDays ? ` · ${action.durationDays} يوم` : ''}
                        {action.reason && <div className="muted truncate">{action.reason}</div>}
                      </td>
                      <td className="muted">{formatDate(action.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty">لا توجد إجراءات سابقة</div>
            )}
          </div>
        </div>

        <UserActions
          userId={user.id}
          status={user.status}
          badges={badges}
          canManageUsers={can(session, 'user.manage')}
          canManageBadges={can(session, 'badge.manage')}
        />
      </div>
    </>
  );
}

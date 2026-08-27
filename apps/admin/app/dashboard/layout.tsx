import { signOut } from '../login/actions';
import { Nav, type NavItem } from '@/components/nav';
import { get } from '@/lib/api';
import { can, requireSession } from '@/lib/session';
import { ROLE_LABELS } from '@/lib/format';
import type { Metrics } from '@/lib/types';

/** Nav is built from the signed-in admin's permissions — no dead links. */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();

  let metrics: Metrics | null = null;
  if (can(session, 'metrics.read')) {
    metrics = await get<Metrics>('/admin/metrics').catch(() => null);
  }

  const items: NavItem[] = [
    { href: '/dashboard', label: 'لوحة المؤشرات', section: 'عام' },
    ...(can(session, 'report.read')
      ? [{
        href: '/dashboard/reports',
        label: 'البلاغات',
        badge: metrics?.trustAndSafety.pendingReports,
        section: 'الثقة والسلامة',
      }] : []),
    ...(can(session, 'appeal.decide')
      ? [{
        href: '/dashboard/appeals',
        label: 'الاعتراضات',
        badge: metrics?.trustAndSafety.openAppeals,
        section: can(session, 'report.read') ? undefined : 'الثقة والسلامة',
      }] : []),
    ...(can(session, 'content.read')
      ? [{ href: '/dashboard/content', label: 'المحتوى', section: 'المنصة' }] : []),
    ...(can(session, 'content.read')
      ? [{ href: '/dashboard/topics', label: 'المواضيع' }] : []),
    ...(can(session, 'user.read')
      ? [{ href: '/dashboard/users', label: 'المستخدمون' }] : []),
    ...(can(session, 'badge.manage')
      ? [{ href: '/dashboard/badges', label: 'الشارات' }] : []),
    ...(can(session, 'admin.manage')
      ? [{ href: '/dashboard/staff', label: 'الفريق والصلاحيات', section: 'الإدارة' }] : []),
  ];

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <strong>المجلس</strong>
          <span>منصة الإدارة الداخلية</span>
        </div>
        <Nav items={items} />
        <div style={{ marginTop: 'auto', paddingTop: 24 }}>
          <div className="muted" style={{ padding: '0 12px 8px', fontSize: '.85rem' }}>
            {session.username}
            <br />
            {session.roles.map((role) => ROLE_LABELS[role] ?? role).join('، ') || 'بدون دور'}
          </div>
          <form action={signOut}>
            <button type="submit" style={{ width: '100%' }}>تسجيل الخروج</button>
          </form>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}

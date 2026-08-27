import Link from 'next/link';
import { get } from '@/lib/api';
import { formatDate, formatNumber, STATUS_LABELS } from '@/lib/format';
import { requirePermission } from '@/lib/session';
import type { AdminUser, Paged } from '@/lib/types';

const statusClass = (status: string) =>
  status === 'active' ? 'badge ok' : status === 'banned' ? 'badge danger' : 'badge warn';

export default async function UsersPage({
  searchParams,
}: { searchParams: Promise<{ q?: string; status?: string; offset?: string }> }) {
  await requirePermission('user.read');
  const params = await searchParams;
  const query = new URLSearchParams({ limit: '25', offset: params.offset ?? '0' });
  if (params.q) query.set('q', params.q);
  if (params.status) query.set('status', params.status);

  const users = await get<Paged<AdminUser>>(`/admin/users?${query}`);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>المستخدمون</h1>
          <p>{formatNumber(users.total)} حساب</p>
        </div>
      </div>

      <form className="card row" style={{ marginBottom: 16 }}>
        <div style={{ flex: '2 1 240px' }}>
          <label htmlFor="q">بحث باسم المستخدم أو البريد</label>
          <input id="q" name="q" defaultValue={params.q} placeholder="quiet_falcon_204" dir="ltr" />
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <label htmlFor="status">الحالة</label>
          <select id="status" name="status" defaultValue={params.status ?? ''}>
            <option value="">الكل</option>
            <option value="active">نشط</option>
            <option value="suspended">موقوف</option>
            <option value="banned">محظور</option>
          </select>
        </div>
        <button className="primary" type="submit">تطبيق</button>
      </form>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>اسم المستخدم</th>
              <th>الحالة</th>
              <th>النقاط</th>
              <th>تغييرات الاسم</th>
              <th>تاريخ الانضمام</th>
            </tr>
          </thead>
          <tbody>
            {users.items.map((user) => (
              <tr key={user.id}>
                <td>
                  <Link href={`/dashboard/users/${user.id}`} style={{ fontWeight: 600 }} dir="ltr">
                    {user.username}
                  </Link>
                </td>
                <td>
                  <span className={statusClass(user.status)}>
                    {STATUS_LABELS[user.status] ?? user.status}
                  </span>
                </td>
                <td className="numeric">{formatNumber(user.postKarma + user.commentKarma)}</td>
                <td className="numeric">{formatNumber(user.usernameChangeCount)}</td>
                <td>{formatDate(user.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!users.items.length && <div className="empty">لا توجد نتائج</div>}
      </div>
    </>
  );
}

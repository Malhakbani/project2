import { get } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/format';
import { requirePermission } from '@/lib/session';
import type { AdminPermission, AdminRole, StaffMember } from '@/lib/types';
import { GrantRoleForm, RevokeRoleForm } from './staff-forms';

interface StaffResponse {
  items: StaffMember[];
  roles: Array<{ role: AdminRole; permissions: AdminPermission[] }>;
}

export default async function StaffPage() {
  await requirePermission('admin.manage');
  const staff = await get<StaffResponse>('/admin/staff');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>الفريق والصلاحيات</h1>
          <p>الأدوار تُبنى للتوسّع مع نمو الفريق — كل دور يجمع صلاحيات محددة</p>
        </div>
      </div>

      <div className="stack">
        <GrantRoleForm roles={staff.roles.map((r) => r.role)} />

        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>اسم المستخدم</th><th>الأدوار</th><th>عدد الصلاحيات</th><th></th></tr>
            </thead>
            <tbody>
              {staff.items.map((member) => (
                <tr key={member.userId}>
                  <td dir="ltr"><strong>{member.username}</strong></td>
                  <td>
                    <div className="inline">
                      {member.roles.map((role) => (
                        <span key={role} className="badge ok">{ROLE_LABELS[role] ?? role}</span>
                      ))}
                    </div>
                  </td>
                  <td className="numeric">{member.permissions.length}</td>
                  <td>
                    <div className="inline">
                      {member.roles.map((role) => (
                        <RevokeRoleForm key={role} userId={member.userId} role={role} />
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!staff.items.length && <div className="empty">لا يوجد أعضاء فريق بعد</div>}
        </div>

        <div className="card">
          <h2>مرجع الأدوار</h2>
          <div className="table-wrap" style={{ marginTop: 12, border: 'none' }}>
            <table>
              <thead><tr><th>الدور</th><th>الصلاحيات</th></tr></thead>
              <tbody>
                {staff.roles.map((role) => (
                  <tr key={role.role}>
                    <td>{ROLE_LABELS[role.role] ?? role.role}</td>
                    <td>
                      <div className="inline">
                        {role.permissions.map((permission) => (
                          <span key={permission} className="badge" dir="ltr">{permission}</span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}

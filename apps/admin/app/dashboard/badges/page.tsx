import { get } from '@/lib/api';
import { requirePermission } from '@/lib/session';
import type { Badge } from '@/lib/types';
import { CreateBadgeForm } from './badge-form';

const KIND_LABELS: Record<string, string> = {
  trust: 'شارة ثقة',
  achievement: 'شارة إنجاز',
  cosmetic: 'شارة تجميلية',
};

export default async function BadgesPage() {
  await requirePermission('badge.manage');
  const badges = await get<{ items: Badge[] }>('/admin/badges');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>الشارات</h1>
          <p>الشارات مفهوم مفتوح: أي شارة مستقبلية تُضاف هنا دون تغيير في قاعدة البيانات</p>
        </div>
      </div>

      <div className="stack">
        <CreateBadgeForm />

        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>الشارة</th><th>المعرّف</th><th>النوع</th><th>الحالة</th></tr>
            </thead>
            <tbody>
              {badges.items.map((badge) => (
                <tr key={badge.id}>
                  <td><strong>{badge.nameAr}</strong> <span className="muted" dir="ltr">{badge.nameEn}</span></td>
                  <td dir="ltr" className="muted">{badge.key}</td>
                  <td>
                    <span className={badge.kind === 'trust' ? 'badge ok' : 'badge'}>
                      {KIND_LABELS[badge.kind] ?? badge.kind}
                    </span>
                  </td>
                  <td>{badge.active ? 'مفعّلة' : 'معطّلة'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!badges.items.length && <div className="empty">لا توجد شارات بعد</div>}
        </div>
      </div>
    </>
  );
}

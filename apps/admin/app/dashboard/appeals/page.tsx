import { get } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { requirePermission } from '@/lib/session';
import type { Appeal, Paged } from '@/lib/types';
import { AppealCard } from './appeal-card';

export default async function AppealsPage() {
  await requirePermission('appeal.decide');
  const appeals = await get<Paged<Appeal>>('/admin/appeals?limit=25&offset=0');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>الاعتراضات</h1>
          <p>
            {formatNumber(appeals.items.length)} اعتراض بانتظار القرار — قرار الإدارة نهائي في
            الاعتراضات المصعّدة
          </p>
        </div>
      </div>

      <div className="stack">
        {appeals.items.map((appeal) => <AppealCard key={appeal.id} appeal={appeal} />)}
        {!appeals.items.length && <div className="card empty">لا توجد اعتراضات مفتوحة</div>}
      </div>
    </>
  );
}

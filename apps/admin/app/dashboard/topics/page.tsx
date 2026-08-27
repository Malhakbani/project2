import { get } from '@/lib/api';
import { formatNumber, STATUS_LABELS } from '@/lib/format';
import { can, requirePermission } from '@/lib/session';
import type { Paged, Topic } from '@/lib/types';
import { CreateTopicForm, TopicStatusForm } from './topic-forms';

export default async function TopicsPage() {
  const session = await requirePermission('content.read');
  const topics = await get<Paged<Topic>>('/admin/topics?limit=100&offset=0');

  const roots = topics.items.filter((t) => !t.parentTopicId);
  const childrenOf = (id: string) => topics.items.filter((t) => t.parentTopicId === id);
  const manage = can(session, 'topic.manage');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>المواضيع</h1>
          <p>{formatNumber(roots.length)} موضوعًا رئيسيًا · {formatNumber(topics.items.length - roots.length)} موضوعًا فرعيًا</p>
        </div>
      </div>

      <div className="stack">
        {manage && <CreateTopicForm roots={roots} />}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>الاسم</th>
                <th>المعرّف</th>
                <th>المتابعون</th>
                <th>المنشورات</th>
                <th>الحالة</th>
                {manage && <th>إجراء</th>}
              </tr>
            </thead>
            <tbody>
              {roots.flatMap((root) => [
                <tr key={root.id}>
                  <td><strong>{root.nameAr}</strong> <span className="muted" dir="ltr">{root.nameEn}</span></td>
                  <td dir="ltr" className="muted">{root.slug}</td>
                  <td className="numeric">{formatNumber(root.followerCount)}</td>
                  <td className="numeric">{formatNumber(root.postCount)}</td>
                  <td>
                    <span className={root.status === 'active' ? 'badge ok' : 'badge'}>
                      {STATUS_LABELS[root.status] ?? root.status}
                    </span>
                  </td>
                  {manage && <td><TopicStatusForm topic={root} /></td>}
                </tr>,
                ...childrenOf(root.id).map((child) => (
                  <tr key={child.id}>
                    <td style={{ paddingInlineStart: 40 }}>
                      ↳ {child.nameAr} <span className="muted" dir="ltr">{child.nameEn}</span>
                    </td>
                    <td dir="ltr" className="muted">{child.slug}</td>
                    <td className="numeric">{formatNumber(child.followerCount)}</td>
                    <td className="numeric">{formatNumber(child.postCount)}</td>
                    <td>
                      <span className={child.status === 'active' ? 'badge ok' : 'badge'}>
                        {STATUS_LABELS[child.status] ?? child.status}
                      </span>
                    </td>
                    {manage && <td><TopicStatusForm topic={child} /></td>}
                  </tr>
                )),
              ])}
            </tbody>
          </table>
          {!topics.items.length && <div className="empty">لا توجد مواضيع بعد</div>}
        </div>
      </div>
    </>
  );
}

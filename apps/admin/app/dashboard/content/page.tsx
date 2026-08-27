import Link from 'next/link';
import { get } from '@/lib/api';
import { formatDate, formatNumber, STATUS_LABELS } from '@/lib/format';
import { can, requirePermission } from '@/lib/session';
import type { AdminComment, AdminPost, Paged } from '@/lib/types';
import { ContentRowActions } from './content-row-actions';

export default async function ContentPage({
  searchParams,
}: { searchParams: Promise<{ kind?: string; q?: string; status?: string; offset?: string }> }) {
  const session = await requirePermission('content.read');
  const params = await searchParams;
  const kind = params.kind === 'comments' ? 'comments' : 'posts';

  const query = new URLSearchParams({ limit: '25', offset: params.offset ?? '0' });
  if (params.q) query.set('q', params.q);
  if (params.status) query.set('status', params.status);

  const data = kind === 'posts'
    ? await get<Paged<AdminPost>>(`/admin/posts?${query}`)
    : await get<Paged<AdminComment>>(`/admin/comments?${query}`);

  const manage = can(session, 'content.manage');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>المحتوى</h1>
          <p>{formatNumber(data.total)} عنصر</p>
        </div>
        <div className="inline">
          <Link className="nav-link" href="/dashboard/content?kind=posts"
            aria-current={kind === 'posts' ? 'page' : undefined}>المنشورات</Link>
          <Link className="nav-link" href="/dashboard/content?kind=comments"
            aria-current={kind === 'comments' ? 'page' : undefined}>التعليقات</Link>
        </div>
      </div>

      <form className="card row" style={{ marginBottom: 16 }}>
        <input type="hidden" name="kind" value={kind} />
        <div style={{ flex: '2 1 240px' }}>
          <label htmlFor="q">بحث في النص</label>
          <input id="q" name="q" defaultValue={params.q} />
        </div>
        <div style={{ flex: '1 1 160px' }}>
          <label htmlFor="status">الحالة</label>
          <select id="status" name="status" defaultValue={params.status ?? ''}>
            <option value="">الكل</option>
            <option value="published">منشور</option>
            <option value="removed">مُزال</option>
          </select>
        </div>
        <button className="primary" type="submit">تطبيق</button>
      </form>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{kind === 'posts' ? 'المنشور' : 'التعليق'}</th>
              <th>الكاتب</th>
              {kind === 'posts' && <th>الموضوع</th>}
              <th>الحالة</th>
              <th>التاريخ</th>
              {manage && <th>إجراء</th>}
            </tr>
          </thead>
          <tbody>
            {kind === 'posts' && (data as Paged<AdminPost>).items.map((post) => (
              <tr key={post.id}>
                <td>
                  <strong>{post.title}</strong>
                  {post.content && <div className="muted truncate">{post.content}</div>}
                </td>
                <td dir="ltr">
                  {post.author
                    ? <Link href={`/dashboard/users/${post.author.id}`}>{post.author.username}</Link>
                    : '—'}
                </td>
                <td>{post.topic?.nameAr ?? '—'}</td>
                <td>
                  <span className={post.status === 'published' ? 'badge ok' : 'badge danger'}>
                    {STATUS_LABELS[post.status] ?? post.status}
                  </span>
                </td>
                <td className="muted">{formatDate(post.createdAt)}</td>
                {manage && (
                  <td>
                    <ContentRowActions targetType="post" targetId={post.id} status={post.status} />
                  </td>
                )}
              </tr>
            ))}

            {kind === 'comments' && (data as Paged<AdminComment>).items.map((comment) => (
              <tr key={comment.id}>
                <td><div className="truncate">{comment.content}</div></td>
                <td dir="ltr">
                  {comment.author
                    ? <Link href={`/dashboard/users/${comment.author.id}`}>{comment.author.username}</Link>
                    : '—'}
                </td>
                <td>
                  <span className={comment.status === 'published' ? 'badge ok' : 'badge danger'}>
                    {STATUS_LABELS[comment.status] ?? comment.status}
                  </span>
                </td>
                <td className="muted">{formatDate(comment.createdAt)}</td>
                {manage && (
                  <td>
                    <ContentRowActions targetType="comment" targetId={comment.id} status={comment.status} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!data.items.length && <div className="empty">لا توجد نتائج</div>}
      </div>
    </>
  );
}

'use client';

import { useActionState } from 'react';
import { SubmitButton } from '@/components/submit-button';
import type { Topic } from '@/lib/types';
import { createTopic, setTopicStatus, type ActionResult } from './actions';

export function CreateTopicForm({ roots }: { roots: Topic[] }) {
  const [state, action] = useActionState(createTopic, {} as ActionResult);

  return (
    <div className="card">
      <h2>إضافة موضوع</h2>
      <p className="muted">المواضيع الرئيسية تُنشأ من المنصة؛ المواضيع الفرعية تتبع موضوعًا رئيسيًا واحدًا.</p>
      {state.error && <div className="alert error" style={{ marginTop: 12 }}>{state.error}</div>}
      {state.ok && <div className="alert info" style={{ marginTop: 12 }}>تمت الإضافة</div>}

      <form action={action} style={{ marginTop: 12 }}>
        <div className="row">
          <div style={{ flex: '1 1 160px' }}>
            <label htmlFor="slug">المعرّف (بالإنجليزية)</label>
            <input id="slug" name="slug" dir="ltr" required placeholder="technology" />
          </div>
          <div style={{ flex: '1 1 160px' }}>
            <label htmlFor="nameAr">الاسم بالعربية</label>
            <input id="nameAr" name="nameAr" required placeholder="تقنية" />
          </div>
          <div style={{ flex: '1 1 160px' }}>
            <label htmlFor="nameEn">الاسم بالإنجليزية</label>
            <input id="nameEn" name="nameEn" dir="ltr" required placeholder="Technology" />
          </div>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <div style={{ flex: '1 1 200px' }}>
            <label htmlFor="parentTopicId">الموضوع الأب (اختياري)</label>
            <select id="parentTopicId" name="parentTopicId" defaultValue="">
              <option value="">— موضوع رئيسي —</option>
              {roots.map((topic) => (
                <option key={topic.id} value={topic.id}>{topic.nameAr}</option>
              ))}
            </select>
          </div>
          <div style={{ flex: '2 1 240px' }}>
            <label htmlFor="interests">وسوم الاهتمام (مفصولة بفاصلة)</label>
            <input id="interests" name="interests" dir="ltr" placeholder="tech, ai" />
          </div>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <div style={{ flex: '1 1 240px' }}>
            <label htmlFor="descriptionAr">الوصف بالعربية</label>
            <input id="descriptionAr" name="descriptionAr" />
          </div>
          <div style={{ flex: '1 1 240px' }}>
            <label htmlFor="descriptionEn">الوصف بالإنجليزية</label>
            <input id="descriptionEn" name="descriptionEn" dir="ltr" />
          </div>
          <SubmitButton className="primary">إضافة</SubmitButton>
        </div>
      </form>
    </div>
  );
}

export function TopicStatusForm({ topic }: { topic: Topic }) {
  const [state, action] = useActionState(setTopicStatus, {} as ActionResult);
  const archiving = topic.status === 'active';

  return (
    <form action={action} className="inline">
      <input type="hidden" name="topicId" value={topic.id} />
      <input type="hidden" name="status" value={archiving ? 'archived' : 'active'} />
      <SubmitButton confirm={archiving ? 'أرشفة هذا الموضوع؟ لن يقبل منشورات جديدة.' : undefined}>
        {archiving ? 'أرشفة' : 'إعادة تنشيط'}
      </SubmitButton>
      {state.error && <span className="badge danger">{state.error}</span>}
    </form>
  );
}

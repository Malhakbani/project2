'use client';

import { useActionState } from 'react';
import { SubmitButton } from '@/components/submit-button';
import { createBadge, type ActionResult } from './actions';

export function CreateBadgeForm() {
  const [state, action] = useActionState(createBadge, {} as ActionResult);

  return (
    <div className="card">
      <h2>إضافة شارة</h2>
      <p className="muted">
        شارات الثقة (مشرف، موثّق) تُعرض بشكل مختلف عن الشارات التجميلية، حتى لا تُقرأ شارة مدفوعة
        على أنها اعتماد رسمي.
      </p>
      {state.error && <div className="alert error" style={{ marginTop: 12 }}>{state.error}</div>}
      {state.ok && <div className="alert info" style={{ marginTop: 12 }}>تمت الإضافة</div>}

      <form action={action} className="row" style={{ marginTop: 12 }}>
        <div style={{ flex: '1 1 140px' }}>
          <label htmlFor="key">المعرّف</label>
          <input id="key" name="key" dir="ltr" required placeholder="verified" />
        </div>
        <div style={{ flex: '1 1 140px' }}>
          <label htmlFor="nameAr">الاسم بالعربية</label>
          <input id="nameAr" name="nameAr" required placeholder="موثّق" />
        </div>
        <div style={{ flex: '1 1 140px' }}>
          <label htmlFor="nameEn">الاسم بالإنجليزية</label>
          <input id="nameEn" name="nameEn" dir="ltr" required placeholder="Verified" />
        </div>
        <div style={{ flex: '1 1 140px' }}>
          <label htmlFor="kind">النوع</label>
          <select id="kind" name="kind">
            <option value="trust">شارة ثقة</option>
            <option value="achievement">شارة إنجاز</option>
            <option value="cosmetic">شارة تجميلية</option>
          </select>
        </div>
        <div style={{ flex: '1 1 140px' }}>
          <label htmlFor="iconRef">مرجع الأيقونة</label>
          <input id="iconRef" name="iconRef" dir="ltr" placeholder="badge.verified" />
        </div>
        <SubmitButton className="primary">إضافة</SubmitButton>
      </form>
    </div>
  );
}

'use client';

import { useActionState } from 'react';
import { requestCode, verifyCode, type LoginState } from './actions';

const initial: LoginState = { step: 'email' };

export default function LoginPage() {
  const [emailState, sendCode, sendingCode] = useActionState(requestCode, initial);
  const [codeState, submitCode, verifying] = useActionState(verifyCode, {
    step: 'code' as const,
    email: emailState.email,
  });

  const onCodeStep = emailState.step === 'code';
  const error = onCodeStep ? codeState.error : emailState.error;

  return (
    <main className="login-wrap">
      <div className="card login-card">
        <h1>منصة إدارة المجلس</h1>
        <p className="muted">الدخول عبر رمز يُرسل إلى بريد العمل</p>

        {error && <div className="alert error" style={{ marginTop: 16 }}>{error}</div>}

        {!onCodeStep ? (
          <form action={sendCode} style={{ marginTop: 20 }}>
            <div className="field">
              <label htmlFor="email">البريد الإلكتروني</label>
              <input id="email" name="email" type="email" dir="ltr" required
                defaultValue={emailState.email} autoComplete="email" />
            </div>
            <button className="primary" type="submit" disabled={sendingCode}>
              {sendingCode ? 'جارٍ الإرسال…' : 'إرسال الرمز'}
            </button>
          </form>
        ) : (
          <form action={submitCode} style={{ marginTop: 20 }}>
            <input type="hidden" name="email" value={emailState.email} />
            <div className="field">
              <label htmlFor="code">رمز التحقق المرسل إلى {emailState.email}</label>
              <input id="code" name="code" inputMode="numeric" dir="ltr" maxLength={6}
                required autoFocus style={{ letterSpacing: '.4em', textAlign: 'center' }} />
            </div>
            <button className="primary" type="submit" disabled={verifying}>
              {verifying ? 'جارٍ التحقق…' : 'تسجيل الدخول'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Language } from '../common/enums';

interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Email is account-critical only — OTP, recovery, security alerts (spec §4.5).
 * Everything else goes to APNs. Resend in production, console in development.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly config: ConfigService) {}

  async sendOtp(to: string, code: string, language: Language): Promise<void> {
    const ar = language === Language.AR;
    await this.send({
      to,
      subject: ar ? `رمز الدخول إلى المجلس: ${code}` : `Your Al Majlis code: ${code}`,
      text: ar
        ? `رمز التحقق الخاص بك هو ${code}. صالح لمدة 10 دقائق. إذا لم تطلبه، تجاهل هذه الرسالة.`
        : `Your verification code is ${code}. It expires in 10 minutes. If you didn't request it, ignore this email.`,
      html: this.wrap(
        ar,
        ar ? 'رمز التحقق' : 'Verification code',
        `<p style="font-size:32px;letter-spacing:8px;font-weight:700;margin:24px 0">${code}</p>`
          + `<p>${ar ? 'صالح لمدة 10 دقائق.' : 'This code expires in 10 minutes.'}</p>`,
      ),
    });
  }

  async sendSecurityAlert(to: string, context: string, language: Language): Promise<void> {
    const ar = language === Language.AR;
    await this.send({
      to,
      subject: ar ? 'تنبيه أمني في المجلس' : 'Al Majlis security alert',
      text: ar ? `تم تسجيل نشاط جديد: ${context}` : `New activity on your account: ${context}`,
      html: this.wrap(
        ar,
        ar ? 'تنبيه أمني' : 'Security alert',
        `<p>${ar ? 'تم تسجيل نشاط جديد على حسابك:' : 'New activity on your account:'} ${context}</p>`,
      ),
    });
  }

  private wrap(ar: boolean, heading: string, body: string): string {
    return `<!doctype html><html lang="${ar ? 'ar' : 'en'}" dir="${ar ? 'rtl' : 'ltr'}">`
      + `<body style="font-family:-apple-system,'SF Arabic',Segoe UI,sans-serif;background:#f6f5f2;padding:32px">`
      + `<div style="max-width:480px;margin:auto;background:#fff;border-radius:16px;padding:32px;text-align:${ar ? 'right' : 'left'}">`
      + `<h1 style="font-size:20px;margin:0 0 8px">${heading}</h1>${body}`
      + `<p style="color:#8a8578;font-size:12px;margin-top:32px">${ar ? 'المجلس' : 'Al Majlis'}</p>`
      + `</div></body></html>`;
  }

  private async send(message: EmailMessage): Promise<void> {
    const provider = this.config.get<string>('email.provider');
    if (provider !== 'resend') {
      this.logger.log(`[email:console] to=${message.to} subject="${message.subject}"`);
      this.logger.debug(message.text);
      return;
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.get<string>('email.resendApiKey')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.config.get<string>('email.from'),
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    });
    if (!res.ok) {
      this.logger.error(`Resend failed (${res.status}): ${await res.text()}`);
      throw new Error('email_send_failed');
    }
  }
}

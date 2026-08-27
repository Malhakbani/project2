/** Arabic-first formatting helpers. Dates use the Gregorian calendar with
 *  Arabic numerals, which is what Saudi products conventionally show. */
const dateFormatter = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const numberFormatter = new Intl.NumberFormat('ar-SA');

export const formatDate = (value: string | Date | null | undefined) =>
  value ? dateFormatter.format(new Date(value)) : '—';

export const formatNumber = (value: number | undefined | null) =>
  numberFormatter.format(value ?? 0);

export function relativeTime(value: string | Date): string {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60000);
  const rtf = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' });
  if (Math.abs(minutes) < 60) return rtf.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(-hours, 'hour');
  return rtf.format(-Math.round(hours / 24), 'day');
}

export const STATUS_LABELS: Record<string, string> = {
  active: 'نشط',
  suspended: 'موقوف',
  banned: 'محظور',
  deleted: 'محذوف',
  published: 'منشور',
  removed: 'مُزال',
  pending: 'قيد الانتظار',
  in_review: 'قيد المراجعة',
  actioned: 'تم اتخاذ إجراء',
  dismissed: 'مرفوض',
  open: 'مفتوح',
  upheld: 'مؤيَّد',
  overturned: 'ملغى',
  escalated: 'مُصعّد',
};

export const REASON_LABELS: Record<string, string> = {
  illegal: 'محتوى مخالف للنظام',
  harassment: 'تحرش أو إساءة',
  hate_speech: 'خطاب كراهية',
  spam: 'سبام أو احتيال',
  sexual_content: 'محتوى جنسي',
  doxxing: 'كشف بيانات شخصية',
  misinformation: 'معلومات مضللة',
  other: 'أخرى',
};

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'مدير عام',
  content_admin: 'مدير محتوى',
  user_admin: 'مدير مستخدمين',
  support: 'دعم',
  analyst: 'محلل بيانات',
};

export const ACTION_LABELS: Record<string, string> = {
  warn: 'تحذير',
  remove_content: 'إزالة محتوى',
  restore_content: 'استعادة محتوى',
  pin_post: 'تثبيت',
  unpin_post: 'إلغاء التثبيت',
  lock_post: 'إغلاق النقاش',
  suspend_user: 'إيقاف مؤقت',
  ban_user: 'حظر دائم',
  unban_user: 'رفع الحظر',
};

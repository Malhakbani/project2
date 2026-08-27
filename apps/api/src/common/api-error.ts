import { HttpException, HttpStatus } from '@nestjs/common';

/** Every failure is a stable code the clients localise themselves; the
 *  bilingual strings here are a fallback for the admin panel and logs. */
export const ERROR_MESSAGES: Record<string, { ar: string; en: string }> = {
  'auth.invalid_email': { ar: 'البريد الإلكتروني غير صالح', en: 'Invalid email address' },
  'auth.otp_invalid': { ar: 'رمز التحقق غير صحيح', en: 'Invalid verification code' },
  'auth.otp_expired': { ar: 'انتهت صلاحية رمز التحقق', en: 'Verification code expired' },
  'auth.otp_too_many_attempts': { ar: 'محاولات كثيرة، اطلب رمزًا جديدًا', en: 'Too many attempts, request a new code' },
  'auth.otp_cooldown': { ar: 'انتظر قليلًا قبل طلب رمز جديد', en: 'Please wait before requesting another code' },
  'auth.unauthorized': { ar: 'يلزم تسجيل الدخول', en: 'Authentication required' },
  'auth.session_invalid': { ar: 'انتهت الجلسة، سجّل الدخول من جديد', en: 'Session expired, please sign in again' },
  'auth.account_banned': { ar: 'تم حظر هذا الحساب', en: 'This account is banned' },
  'auth.account_suspended': { ar: 'الحساب موقوف مؤقتًا', en: 'This account is temporarily suspended' },
  'rate.limited': { ar: 'عدد كبير من الطلبات، حاول لاحقًا', en: 'Too many requests, try again later' },
  'user.not_found': { ar: 'المستخدم غير موجود', en: 'User not found' },
  'user.username_taken': { ar: 'اسم المستخدم محجوز', en: 'That username is taken' },
  'user.username_invalid': { ar: 'اسم المستخدم غير صالح', en: 'That username is not allowed' },
  'user.username_blocked': { ar: 'اسم المستخدم مخالف للسياسة', en: 'That username violates the naming policy' },
  'user.username_cooldown': { ar: 'لا يمكن تغيير الاسم قبل انتهاء مدة الانتظار', en: 'Username can only be changed after the cooldown period' },
  'user.username_payment_required': { ar: 'تغيير الاسم يتطلب عملية شراء', en: 'This username change requires a purchase' },
  'user.cannot_follow_self': { ar: 'لا يمكنك متابعة نفسك', en: 'You cannot follow yourself' },
  'topic.not_found': { ar: 'الموضوع غير موجود', en: 'Topic not found' },
  'topic.slug_taken': { ar: 'المعرف محجوز', en: 'That topic slug is taken' },
  'topic.nesting_too_deep': { ar: 'لا يمكن إنشاء موضوع فرعي داخل موضوع فرعي', en: 'Subtopics cannot be nested further' },
  'topic.archived': { ar: 'هذا الموضوع مؤرشف', en: 'This topic is archived' },
  'post.not_found': { ar: 'المنشور غير موجود', en: 'Post not found' },
  'post.locked': { ar: 'أُغلق النقاش في هذا المنشور', en: 'This post is locked' },
  'post.invalid_payload': { ar: 'محتوى المنشور غير مكتمل', en: 'Post content is incomplete for this type' },
  'comment.not_found': { ar: 'التعليق غير موجود', en: 'Comment not found' },
  'comment.too_deep': { ar: 'تجاوزت الحد الأقصى لتداخل الردود', en: 'Maximum reply depth reached' },
  'vote.invalid_value': { ar: 'قيمة تصويت غير صالحة', en: 'Invalid vote value' },
  'moderation.forbidden': { ar: 'لا تملك صلاحية الإشراف هنا', en: 'You do not moderate this topic' },
  'moderation.report_not_found': { ar: 'البلاغ غير موجود', en: 'Report not found' },
  'moderation.self_report': { ar: 'لا يمكنك الإبلاغ عن محتواك', en: 'You cannot report your own content' },
  'moderation.duplicate_report': { ar: 'سبق أن أبلغت عن هذا المحتوى', en: 'You already reported this' },
  'appeal.not_found': { ar: 'الاعتراض غير موجود', en: 'Appeal not found' },
  'appeal.window_closed': { ar: 'انتهت مهلة الاعتراض', en: 'The appeal window has closed' },
  'appeal.duplicate': { ar: 'يوجد اعتراض قائم على هذا الإجراء', en: 'An appeal already exists for this action' },
  'appeal.same_reviewer': { ar: 'يجب أن يراجع الاعتراض مشرف آخر', en: 'Appeals must be reviewed by a different moderator' },
  'admin.forbidden': { ar: 'صلاحيات غير كافية', en: 'Insufficient permissions' },
  'badge.not_found': { ar: 'الشارة غير موجودة', en: 'Badge not found' },
  'entitlement.duplicate_transaction': { ar: 'تمت معالجة هذه العملية مسبقًا', en: 'This transaction was already processed' },
  'content.forbidden': { ar: 'لا تملك صلاحية على هذا المحتوى', en: 'You cannot modify this content' },
  'validation.failed': { ar: 'بيانات غير صالحة', en: 'Validation failed' },
};

export class ApiError extends HttpException {
  constructor(
    public readonly code: keyof typeof ERROR_MESSAGES | string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    public readonly details?: Record<string, unknown>,
  ) {
    const messages = ERROR_MESSAGES[code] ?? { ar: 'حدث خطأ', en: 'Something went wrong' };
    super({ code, messageAr: messages.ar, messageEn: messages.en, details }, status);
  }

  static notFound(code: string, details?: Record<string, unknown>) {
    return new ApiError(code, HttpStatus.NOT_FOUND, details);
  }
  static forbidden(code: string, details?: Record<string, unknown>) {
    return new ApiError(code, HttpStatus.FORBIDDEN, details);
  }
  static unauthorized(code: string, details?: Record<string, unknown>) {
    return new ApiError(code, HttpStatus.UNAUTHORIZED, details);
  }
  static conflict(code: string, details?: Record<string, unknown>) {
    return new ApiError(code, HttpStatus.CONFLICT, details);
  }
  static tooMany(code: string, details?: Record<string, unknown>) {
    return new ApiError(code, HttpStatus.TOO_MANY_REQUESTS, details);
  }
  static paymentRequired(code: string, details?: Record<string, unknown>) {
    return new ApiError(code, HttpStatus.PAYMENT_REQUIRED, details);
  }
}

import {
  ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ERROR_MESSAGES } from './api-error';
import { resolveLanguage } from './language';

/** Uniform error envelope: { error: { code, message, messageAr, messageEn } }. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const lang = resolveLanguage(req.headers['accept-language'] as string | undefined);

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'server.error';
    let messageAr = 'حدث خطأ في الخادم';
    let messageEn = 'Internal server error';
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse() as any;
      if (body && typeof body === 'object' && body.code) {
        code = body.code;
        messageAr = body.messageAr;
        messageEn = body.messageEn;
        details = body.details;
      } else {
        code = status === HttpStatus.BAD_REQUEST ? 'validation.failed' : `http.${status}`;
        const fallback = ERROR_MESSAGES[code];
        messageEn = fallback?.en ?? (Array.isArray(body?.message) ? body.message.join(', ') : body?.message ?? messageEn);
        messageAr = fallback?.ar ?? messageAr;
        details = Array.isArray(body?.message) ? { fields: body.message } : undefined;
      }
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    res.status(status).json({
      error: { code, message: lang === 'ar' ? messageAr : messageEn, messageAr, messageEn, details },
    });
  }
}

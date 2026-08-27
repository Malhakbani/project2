import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiError } from '../../../common/api-error';
import { ADMIN_PERMISSIONS_KEY, AuthenticatedUser } from '../../../common/decorators';
import { AdminPermission } from '../../../common/enums';

/** RBAC gate for the internal admin platform (spec §4.7). */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<AdminPermission[]>(ADMIN_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) ?? [];
    const user: AuthenticatedUser | undefined = context.switchToHttp().getRequest().user;
    if (!user) throw ApiError.unauthorized('auth.unauthorized');
    if (!user.permissions?.includes(AdminPermission.ADMIN_PANEL_ACCESS)) {
      throw ApiError.forbidden('admin.forbidden');
    }
    const missing = required.filter((p) => !user.permissions.includes(p));
    if (missing.length) throw ApiError.forbidden('admin.forbidden', { missing });
    return true;
  }
}

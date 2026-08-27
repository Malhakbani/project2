import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { AdminPermission, Language } from './enums';
import { resolveLanguage } from './language';

export interface AuthenticatedUser {
  id: string;
  username: string;
  sessionId: string;
  adminRoles: string[];
  permissions: AdminPermission[];
}

export const IS_PUBLIC_KEY = 'isPublic';
/** Endpoint works signed-out; a valid token is still parsed when present. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ADMIN_PERMISSIONS_KEY = 'adminPermissions';
export const RequirePermissions = (...permissions: AdminPermission[]) =>
  SetMetadata(ADMIN_PERMISSIONS_KEY, permissions);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser =>
    ctx.switchToHttp().getRequest().user,
);

/** Optional variant for @Public() endpoints that personalise when signed in. */
export const OptionalUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined =>
    ctx.switchToHttp().getRequest().user,
);

export const ReqLanguage = createParamDecorator((_data: unknown, ctx: ExecutionContext): Language =>
  resolveLanguage(ctx.switchToHttp().getRequest().headers['accept-language']),
);

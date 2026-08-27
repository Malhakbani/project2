import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { IS_PUBLIC_KEY } from '../../../common/decorators';
import { ADMIN_ROLE_PERMISSIONS, AdminPermission, AdminRole, UserStatus } from '../../../common/enums';
import { AdminAssignment, User } from '../../../database/entities';
import { TokenService } from '../token.service';

/**
 * Applied globally. `@Public()` endpoints still get `req.user` populated when a
 * valid token is present, which is how signed-in personalisation (vote state,
 * follow state) reaches otherwise-public feeds.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(AdminAssignment) private readonly admins: Repository<AdminAssignment>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const req = context.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (!token) {
      if (isPublic) return true;
      throw ApiError.unauthorized('auth.unauthorized');
    }

    let payload: { sub: string; sid: string };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      if (isPublic) return true;
      throw ApiError.unauthorized('auth.session_invalid');
    }

    if (!(await this.tokens.isSessionActive(payload.sid))) {
      if (isPublic) return true;
      throw ApiError.unauthorized('auth.session_invalid');
    }

    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user || user.status === UserStatus.DELETED) {
      if (isPublic) return true;
      throw ApiError.unauthorized('auth.session_invalid');
    }
    if (user.status === UserStatus.BANNED) throw ApiError.forbidden('auth.account_banned');
    if (
      user.status === UserStatus.SUSPENDED
      && user.suspendedUntil
      && user.suspendedUntil.getTime() > Date.now()
      && req.method !== 'GET'
    ) {
      // A suspended user keeps read access (including their appeal), loses write.
      throw ApiError.forbidden('auth.account_suspended', {
        until: user.suspendedUntil.toISOString(),
      });
    }

    const assignments = await this.admins.find({ where: { userId: user.id } });
    const roles = assignments.map((a) => a.role as AdminRole);
    const permissions = [
      ...new Set(roles.flatMap((role) => ADMIN_ROLE_PERMISSIONS[role] ?? [])),
    ] as AdminPermission[];

    req.user = {
      id: user.id,
      username: user.username,
      sessionId: payload.sid,
      adminRoles: roles,
      permissions,
    };
    return true;
  }
}

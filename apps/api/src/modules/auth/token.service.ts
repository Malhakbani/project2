import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { Session } from '../../database/entities';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
  ) {}

  /** Short-lived JWT + opaque refresh token stored hashed (rotated on use). */
  async issue(userId: string, opts: { deviceId?: string; userAgent?: string } = {}): Promise<TokenPair> {
    const accessTtl = this.config.get<number>('auth.accessTtl')!;
    const refreshTtl = this.config.get<number>('auth.refreshTtl')!;
    const refreshToken = randomBytes(48).toString('base64url');

    const session = await this.sessions.save(
      this.sessions.create({
        userId,
        refreshTokenHash: sha256(refreshToken),
        deviceId: opts.deviceId ?? null,
        userAgent: opts.userAgent?.slice(0, 255) ?? null,
        expiresAt: new Date(Date.now() + refreshTtl * 1000),
      }),
    );

    const accessToken = await this.jwt.signAsync(
      { sub: userId, sid: session.id },
      { expiresIn: accessTtl },
    );
    return { accessToken, refreshToken, expiresIn: accessTtl };
  }

  /** Rotates: the presented refresh token is revoked as the new pair is minted. */
  async rotate(refreshToken: string): Promise<{ tokens: TokenPair; userId: string }> {
    const session = await this.sessions.findOne({
      where: { refreshTokenHash: sha256(refreshToken), revokedAt: IsNull() },
    });
    if (!session || session.expiresAt.getTime() < Date.now()) {
      throw ApiError.unauthorized('auth.session_invalid');
    }
    session.revokedAt = new Date();
    await this.sessions.save(session);
    const tokens = await this.issue(session.userId, { deviceId: session.deviceId ?? undefined });
    return { tokens, userId: session.userId };
  }

  async revoke(sessionId: string): Promise<void> {
    await this.sessions.update({ id: sessionId }, { revokedAt: new Date() });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.sessions.update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  async isSessionActive(sessionId: string): Promise<boolean> {
    const session = await this.sessions.findOne({ where: { id: sessionId, revokedAt: IsNull() } });
    return !!session && session.expiresAt.getTime() > Date.now();
  }
}

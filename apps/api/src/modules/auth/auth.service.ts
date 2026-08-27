import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { Language, UserStatus } from '../../common/enums';
import { OtpCode, OtpPurpose, User } from '../../database/entities';
import { EmailService } from '../../providers/email.service';
import { RateLimitService } from '../../providers/rate-limit.service';
import { UsernameService } from '../users/username.service';
import { TokenService, TokenPair } from './token.service';

const hashCode = (code: string, email: string) =>
  createHash('sha256').update(`${email}:${code}`).digest('hex');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(OtpCode) private readonly otps: Repository<OtpCode>,
    private readonly usernames: UsernameService,
    private readonly tokens: TokenService,
    private readonly email: EmailService,
    private readonly rateLimit: RateLimitService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Signup and login are the same door: we send a code to the address and only
   * decide whether to create an account once it's proven (spec §4.1). That also
   * means this endpoint never reveals whether an email is registered.
   */
  async requestOtp(email: string, language: Language, ip?: string): Promise<{ sent: true; expiresInSeconds: number }> {
    const emailLower = email.trim().toLowerCase();
    await this.rateLimit.consume(`otp:email:${emailLower}`, 5, 3600);
    if (ip) await this.rateLimit.consume(`otp:ip:${ip}`, 20, 3600);

    const cooldownKey = `otp:cooldown:${emailLower}`;
    if (await this.rateLimit.check(cooldownKey)) throw ApiError.tooMany('auth.otp_cooldown');

    const existing = await this.users.findOne({
      where: { email: emailLower },
      select: { id: true, status: true },
      withDeleted: true,
    });
    if (existing?.status === UserStatus.BANNED) throw ApiError.forbidden('auth.account_banned');

    const ttl = this.config.get<number>('auth.otpTtlSeconds')!;
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');

    // Invalidate any code still outstanding for this address.
    await this.otps.update(
      { emailLower, purpose: OtpPurpose.LOGIN, consumedAt: IsNull() },
      { consumedAt: new Date() },
    );
    await this.otps.save(
      this.otps.create({
        emailLower,
        purpose: OtpPurpose.LOGIN,
        codeHash: hashCode(code, emailLower),
        expiresAt: new Date(Date.now() + ttl * 1000),
        requestIp: ip ?? null,
      }),
    );

    await this.email.sendOtp(emailLower, code, language);
    await this.rateLimit.mark(cooldownKey, this.config.get<number>('auth.otpResendCooldownSeconds')!);
    return { sent: true, expiresInSeconds: ttl };
  }

  async verifyOtp(input: {
    email: string;
    code: string;
    language?: Language;
    deviceId?: string;
    userAgent?: string;
  }): Promise<{ tokens: TokenPair; user: User; isNewUser: boolean }> {
    const emailLower = input.email.trim().toLowerCase();
    await this.rateLimit.consume(`otp:verify:${emailLower}`, 10, 900);

    const otp = await this.otps.findOne({
      where: { emailLower, purpose: OtpPurpose.LOGIN, consumedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
    if (!otp) throw new ApiError('auth.otp_invalid');
    if (otp.expiresAt.getTime() < Date.now()) throw new ApiError('auth.otp_expired');
    if (otp.attempts >= this.config.get<number>('auth.otpMaxAttempts')!) {
      throw ApiError.tooMany('auth.otp_too_many_attempts');
    }

    const expected = Buffer.from(otp.codeHash);
    const provided = Buffer.from(hashCode(input.code, emailLower));
    const matches = expected.length === provided.length && timingSafeEqual(expected, provided);
    if (!matches) {
      await this.otps.update({ id: otp.id }, { attempts: otp.attempts + 1 });
      throw new ApiError('auth.otp_invalid');
    }

    await this.otps.update({ id: otp.id }, { consumedAt: new Date() });

    let user = await this.users.findOne({ where: { email: emailLower } });
    let isNewUser = false;

    if (!user) {
      // Auto-generated handle, usable immediately — no signup form (spec §4.1).
      const username = await this.usernames.generate();
      user = await this.users.save(
        this.users.create({
          email: emailLower,
          username,
          usernameLower: username,
          languagePref: input.language ?? Language.AR,
          status: UserStatus.ACTIVE,
        }),
      );
      isNewUser = true;
      this.logger.log(`New account ${user.id} (${username})`);
    } else {
      this.assertUsable(user);
      if (input.language && user.languagePref !== input.language) {
        user.languagePref = input.language;
      }
      user.lastActiveAt = new Date();
      await this.users.save(user);
      if (input.deviceId) {
        await this.email
          .sendSecurityAlert(emailLower, `device ${input.deviceId.slice(0, 8)}`, user.languagePref)
          .catch((err) => this.logger.warn(`Security alert failed: ${err.message}`));
      }
    }

    const tokens = await this.tokens.issue(user.id, {
      deviceId: input.deviceId,
      userAgent: input.userAgent,
    });
    return { tokens, user, isNewUser };
  }

  /** Suspensions lapse on their own; bans do not. */
  assertUsable(user: User): void {
    if (user.status === UserStatus.BANNED) throw ApiError.forbidden('auth.account_banned');
    if (user.status === UserStatus.SUSPENDED) {
      if (user.suspendedUntil && user.suspendedUntil.getTime() > Date.now()) {
        throw ApiError.forbidden('auth.account_suspended', {
          until: user.suspendedUntil.toISOString(),
        });
      }
      user.status = UserStatus.ACTIVE;
      user.suspendedUntil = null;
      void this.users.save(user);
    }
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const { tokens, userId } = await this.tokens.rotate(refreshToken);
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw ApiError.unauthorized('auth.session_invalid');
    this.assertUsable(user);
    return tokens;
  }

  async logout(sessionId: string): Promise<void> {
    await this.tokens.revoke(sessionId);
  }
}

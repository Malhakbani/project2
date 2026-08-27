import { Body, Controller, Get, Ip, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Public, ReqLanguage } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/decorators';
import { Language } from '../../common/enums';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { RefreshDto, RequestOtpDto, VerifyOtpDto } from './dto/auth.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  /** Same endpoint for signup and login — the account is created on verify. */
  @Public()
  @Post('otp/request')
  request(@Body() dto: RequestOtpDto, @ReqLanguage() headerLang: Language, @Ip() ip: string) {
    return this.auth.requestOtp(dto.email, dto.language ?? headerLang, ip);
  }

  @Public()
  @Post('otp/verify')
  async verify(@Body() dto: VerifyOtpDto, @Req() req: Request, @ReqLanguage() headerLang: Language) {
    const { tokens, user, isNewUser } = await this.auth.verifyOtp({
      email: dto.email,
      code: dto.code,
      language: dto.language ?? headerLang,
      deviceId: dto.deviceId,
      userAgent: req.headers['user-agent'],
    });
    return { ...tokens, isNewUser, user: await this.users.toPrivateProfile(user.id) };
  }

  @Public()
  @Post('refresh')
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post('logout')
  async logout(@CurrentUser() user: AuthenticatedUser) {
    await this.auth.logout(user.sessionId);
    return { ok: true };
  }

  @Get('session')
  session(@CurrentUser() user: AuthenticatedUser) {
    return {
      id: user.id,
      username: user.username,
      adminRoles: user.adminRoles,
      permissions: user.permissions,
    };
  }
}

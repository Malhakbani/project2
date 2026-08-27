import { Body, Controller, Delete, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/decorators';
import { PaginationQuery } from '../../common/pagination';
import { NotificationsService } from './notifications.service';

class RegisterDeviceDto {
  @IsString() @MaxLength(255) token: string;
  @IsOptional() @IsString() platform?: string;
  @IsOptional() @IsString() locale?: string;
}

class MarkReadDto {
  @IsOptional() @IsArray() @IsString({ each: true }) ids?: string[];
}

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQuery) {
    return this.notifications.list(user.id, query.limit!, query.offset!);
  }

  @Get('unread-count')
  async unread(@CurrentUser() user: AuthenticatedUser) {
    return { unread: await this.notifications.unreadCount(user.id) };
  }

  @Post('read')
  markRead(@CurrentUser() user: AuthenticatedUser, @Body() dto: MarkReadDto) {
    return this.notifications.markRead(user.id, dto.ids);
  }

  @Post('devices')
  async register(@CurrentUser() user: AuthenticatedUser, @Body() dto: RegisterDeviceDto) {
    await this.notifications.registerDevice(
      user.id, dto.token, dto.platform ?? 'ios', dto.locale ?? 'ar',
    );
    return { ok: true };
  }

  @Delete('devices')
  async unregister(@CurrentUser() user: AuthenticatedUser, @Body() dto: RegisterDeviceDto) {
    await this.notifications.unregisterDevice(user.id, dto.token);
    return { ok: true };
  }
}

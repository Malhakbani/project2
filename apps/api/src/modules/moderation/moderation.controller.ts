import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/decorators';
import { PaginationQuery } from '../../common/pagination';
import { AppealsService } from './appeals.service';
import {
  CreateAppealDto, CreateReportDto, DecideAppealDto, ModerationActionDto,
  QueueQuery, ResolveReportDto,
} from './dto/moderation.dto';
import { ModerationService } from './moderation.service';

@ApiTags('moderation')
@Controller()
export class ModerationController {
  constructor(
    private readonly moderation: ModerationService,
    private readonly appeals: AppealsService,
  ) {}

  /** Anyone can report a post, comment or user (spec §4.6). */
  @Post('reports')
  async report(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateReportDto) {
    const report = await this.moderation.report(user, dto);
    return { id: report.id, status: report.status, createdAt: report.createdAt };
  }

  @Get('moderation/queue')
  queue(@CurrentUser() user: AuthenticatedUser, @Query() query: QueueQuery) {
    return this.moderation.queue(user, {
      topicId: query.topicId,
      status: query.status,
      reason: query.reason,
      limit: query.limit!,
      offset: query.offset!,
    });
  }

  @Post('moderation/actions')
  async act(@CurrentUser() user: AuthenticatedUser, @Body() dto: ModerationActionDto) {
    const action = await this.moderation.act(user, dto);
    return {
      id: action.id, action: action.action, targetType: action.targetType,
      targetId: action.targetId, createdAt: action.createdAt,
    };
  }

  @Post('moderation/reports/:id/resolve')
  async resolve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ResolveReportDto,
  ) {
    const report = await this.moderation.resolveReport(user, id, dto.status, dto.note);
    return { id: report.id, status: report.status };
  }

  /** Prior sanctions + the ladder's next rung for this user. */
  @Get('moderation/users/:userId/history')
  async history(@CurrentUser() user: AuthenticatedUser, @Param('userId') userId: string) {
    return {
      actions: await this.moderation.history(userId),
      ...(await this.moderation.suggestNext(userId)),
    };
  }

  @Post('appeals')
  async appeal(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateAppealDto) {
    const appeal = await this.appeals.create(user, dto.actionId, dto.message);
    return { id: appeal.id, status: appeal.status, createdAt: appeal.createdAt };
  }

  @Get('appeals/mine')
  mine(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQuery) {
    return this.appeals.mine(user.id, query.limit!, query.offset!);
  }

  @Get('appeals/queue')
  appealQueue(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQuery) {
    return this.appeals.queue(user, query.limit!, query.offset!);
  }

  @Post('appeals/:id/decide')
  async decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: DecideAppealDto,
  ) {
    const appeal = await this.appeals.decide(user, id, dto);
    return { id: appeal.id, status: appeal.status, decidedAt: appeal.decidedAt };
  }
}

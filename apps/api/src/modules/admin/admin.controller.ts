import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/decorators';
import {
  AdminPermission, AdminRole, ModerationActionType, ReportStatus, TargetType, UserStatus,
} from '../../common/enums';
import { PaginationQuery } from '../../common/pagination';
import { AdminGuard } from '../auth/guards/admin.guard';
import { EntitlementsService } from '../entitlements/entitlements.service';
import { AppealsService } from '../moderation/appeals.service';
import { QueueQuery } from '../moderation/dto/moderation.dto';
import { ModerationService } from '../moderation/moderation.service';
import { CreateTopicDto, UpdateTopicDto } from '../topics/dto/topics.dto';
import { TopicsService } from '../topics/topics.service';
import { AdminService } from './admin.service';
import {
  AdminContentActionDto, AdminContentQuery, AdminUserQuery, AdminUserStatusDto,
  CreateBadgeDto, GrantBadgeDto, GrantEntitlementDto, GrantRoleDto,
} from './dto/admin.dto';

/**
 * The internal admin platform's API surface (spec §4.7). Every route is
 * RBAC-gated: panel access plus the specific permission the action needs.
 */
@ApiTags('admin')
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly moderation: ModerationService,
    private readonly appeals: AppealsService,
    private readonly topics: TopicsService,
    private readonly entitlements: EntitlementsService,
  ) {}

  @Get('metrics')
  @RequirePermissions(AdminPermission.METRICS_READ)
  metrics() {
    return this.admin.metrics();
  }

  @Get('me')
  session(@CurrentUser() user: AuthenticatedUser) {
    return { id: user.id, username: user.username, roles: user.adminRoles, permissions: user.permissions };
  }

  // --- Users ---------------------------------------------------------------

  @Get('users')
  @RequirePermissions(AdminPermission.USER_READ)
  listUsers(@Query() query: AdminUserQuery) {
    return this.admin.listUsers(query);
  }

  @Get('users/:id')
  @RequirePermissions(AdminPermission.USER_READ)
  getUser(@Param('id') id: string) {
    return this.admin.getUser(id);
  }

  /** Suspend / ban / reinstate, routed through the audited moderation path. */
  @Patch('users/:id/status')
  @RequirePermissions(AdminPermission.USER_MANAGE)
  async setUserStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AdminUserStatusDto,
  ) {
    const action = dto.status === UserStatus.BANNED
      ? ModerationActionType.BAN_USER
      : dto.status === UserStatus.SUSPENDED
        ? ModerationActionType.SUSPEND_USER
        : ModerationActionType.UNBAN_USER;

    await this.moderation.act(actor, {
      action,
      targetType: TargetType.USER,
      targetId: id,
      reason: dto.reason,
      durationDays: dto.durationDays,
    });
    return this.admin.getUser(id);
  }

  @Get('users/:id/moderation-history')
  @RequirePermissions(AdminPermission.USER_READ)
  async userHistory(@Param('id') id: string) {
    return {
      actions: await this.moderation.history(id),
      ...(await this.moderation.suggestNext(id)),
    };
  }

  // --- Content -------------------------------------------------------------

  @Get('posts')
  @RequirePermissions(AdminPermission.CONTENT_READ)
  listPosts(@Query() query: AdminContentQuery) {
    return this.admin.listContent('posts', query);
  }

  @Get('comments')
  @RequirePermissions(AdminPermission.CONTENT_READ)
  listComments(@Query() query: AdminContentQuery) {
    return this.admin.listContent('comments', query);
  }

  @Post('content/remove')
  @RequirePermissions(AdminPermission.CONTENT_MANAGE)
  async removeContent(@CurrentUser() actor: AuthenticatedUser, @Body() dto: AdminContentActionDto) {
    const action = await this.moderation.act(actor, {
      action: ModerationActionType.REMOVE_CONTENT,
      targetType: dto.targetType,
      targetId: dto.targetId,
      reason: dto.reason,
    });
    return { id: action.id, action: action.action };
  }

  @Post('content/restore')
  @RequirePermissions(AdminPermission.CONTENT_MANAGE)
  async restoreContent(@CurrentUser() actor: AuthenticatedUser, @Body() dto: AdminContentActionDto) {
    const action = await this.moderation.act(actor, {
      action: ModerationActionType.RESTORE_CONTENT,
      targetType: dto.targetType,
      targetId: dto.targetId,
      reason: dto.reason,
    });
    return { id: action.id, action: action.action };
  }

  // --- Topics --------------------------------------------------------------

  @Get('topics')
  @RequirePermissions(AdminPermission.CONTENT_READ)
  listTopics(@Query() query: AdminContentQuery) {
    return this.topics.list({ limit: query.limit, offset: query.offset, q: query.q } as any);
  }

  @Post('topics')
  @RequirePermissions(AdminPermission.TOPIC_MANAGE)
  createTopic(@CurrentUser() actor: AuthenticatedUser, @Body() dto: CreateTopicDto) {
    return this.topics.create(actor, dto);
  }

  @Patch('topics/:id')
  @RequirePermissions(AdminPermission.TOPIC_MANAGE)
  updateTopic(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateTopicDto,
  ) {
    return this.topics.update(actor, id, dto);
  }

  // --- Reports & appeals ---------------------------------------------------

  @Get('reports')
  @RequirePermissions(AdminPermission.REPORT_READ)
  reports(@CurrentUser() actor: AuthenticatedUser, @Query() query: QueueQuery) {
    return this.moderation.queue(actor, {
      topicId: query.topicId,
      status: query.status ?? ReportStatus.PENDING,
      reason: query.reason,
      limit: query.limit!,
      offset: query.offset!,
    });
  }

  @Get('appeals')
  @RequirePermissions(AdminPermission.APPEAL_DECIDE)
  appealQueue(@CurrentUser() actor: AuthenticatedUser, @Query() query: PaginationQuery) {
    return this.appeals.queue(actor, query.limit!, query.offset!);
  }

  // --- Staff / RBAC --------------------------------------------------------

  @Get('staff')
  @RequirePermissions(AdminPermission.ADMIN_MANAGE)
  staff() {
    return this.admin.listStaff();
  }

  @Post('staff')
  @RequirePermissions(AdminPermission.ADMIN_MANAGE)
  async grantRole(@CurrentUser() actor: AuthenticatedUser, @Body() dto: GrantRoleDto) {
    const assignment = await this.admin.grantRole(actor, dto.userId, dto.role);
    return { userId: assignment.userId, role: assignment.role };
  }

  @Delete('staff/:userId/:role')
  @RequirePermissions(AdminPermission.ADMIN_MANAGE)
  revokeRole(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('userId') userId: string,
    @Param('role') role: AdminRole,
  ) {
    return this.admin.revokeRole(actor, userId, role);
  }

  // --- Badges & entitlements ----------------------------------------------

  @Get('badges')
  @RequirePermissions(AdminPermission.BADGE_MANAGE)
  badges() {
    return this.admin.listBadges();
  }

  @Post('badges')
  @RequirePermissions(AdminPermission.BADGE_MANAGE)
  createBadge(@Body() dto: CreateBadgeDto) {
    return this.admin.createBadge(dto);
  }

  @Post('users/:id/badges')
  @RequirePermissions(AdminPermission.BADGE_MANAGE)
  grantBadge(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: GrantBadgeDto,
  ) {
    return this.admin.grantBadge(actor, id, dto.badgeId);
  }

  @Delete('users/:id/badges/:badgeId')
  @RequirePermissions(AdminPermission.BADGE_MANAGE)
  revokeBadge(@Param('id') id: string, @Param('badgeId') badgeId: string) {
    return this.admin.revokeBadge(id, badgeId);
  }

  @Post('users/:id/entitlements')
  @RequirePermissions(AdminPermission.USER_MANAGE)
  async grantEntitlement(@Param('id') id: string, @Body() dto: GrantEntitlementDto) {
    const entitlement = await this.entitlements.grant(id, dto.type, { note: dto.note });
    return { id: entitlement.id, type: entitlement.type, status: entitlement.status };
  }
}

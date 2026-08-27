import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { AuthenticatedUser } from '../../common/decorators';
import {
  ActorScope, AdminPermission, ContentStatus, ModerationActionType,
  ModeratorPermission, NotificationType, ReportStatus, TargetType, UserStatus,
} from '../../common/enums';
import { page } from '../../common/pagination';
import {
  Comment, ModerationAction, Post, Report, User,
} from '../../database/entities';
import { SearchService } from '../../providers/search.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PostsService } from '../content/posts.service';
import { ModeratorsService } from '../topics/moderators.service';
import { ModerationActionDto } from './dto/moderation.dto';

interface ResolvedTarget {
  topicId: string | null;
  targetUserId: string | null;
  post?: Post;
  comment?: Comment;
  user?: User;
}

/**
 * The escalation ladder from spec §4.6: warning + content removal, then a
 * temporary suspension, then a permanent ban. `suggestNext` reads the user's
 * prior sanctions so a moderator sees the correct next rung instead of
 * guessing, but never applies it on its own.
 */
const LADDER: ModerationActionType[] = [
  ModerationActionType.WARN,
  ModerationActionType.SUSPEND_USER,
  ModerationActionType.BAN_USER,
];

@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);

  constructor(
    @InjectRepository(Report) private readonly reports: Repository<Report>,
    @InjectRepository(ModerationAction) private readonly actions: Repository<ModerationAction>,
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    @InjectRepository(Comment) private readonly comments: Repository<Comment>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly moderators: ModeratorsService,
    private readonly notifications: NotificationsService,
    private readonly postsService: PostsService,
    private readonly search: SearchService,
  ) {}

  async resolveTarget(targetType: TargetType, targetId: string): Promise<ResolvedTarget> {
    if (targetType === TargetType.POST) {
      const post = await this.posts.findOne({ where: { id: targetId } });
      if (!post) throw ApiError.notFound('post.not_found');
      return { topicId: post.topicId, targetUserId: post.authorId, post };
    }
    if (targetType === TargetType.COMMENT) {
      const comment = await this.comments.findOne({ where: { id: targetId } });
      if (!comment) throw ApiError.notFound('comment.not_found');
      const post = await this.posts.findOne({ where: { id: comment.postId } });
      return { topicId: post?.topicId ?? null, targetUserId: comment.authorId, comment, post: post ?? undefined };
    }
    const user = await this.users.findOne({ where: { id: targetId } });
    if (!user) throw ApiError.notFound('user.not_found');
    return { topicId: null, targetUserId: user.id, user };
  }

  async report(reporter: AuthenticatedUser, input: {
    targetType: TargetType; targetId: string; reason: string; details?: string;
  }): Promise<Report> {
    const target = await this.resolveTarget(input.targetType, input.targetId);
    if (target.targetUserId === reporter.id) throw new ApiError('moderation.self_report');

    const duplicate = await this.reports.findOne({
      where: {
        reporterId: reporter.id,
        targetType: input.targetType,
        targetId: input.targetId,
        status: In([ReportStatus.PENDING, ReportStatus.IN_REVIEW]),
      },
    });
    if (duplicate) throw ApiError.conflict('moderation.duplicate_report');

    return this.reports.save(
      this.reports.create({
        reporterId: reporter.id,
        targetType: input.targetType,
        targetId: input.targetId,
        topicId: target.topicId,
        targetUserId: target.targetUserId,
        reason: input.reason as any,
        details: input.details ?? null,
      }),
    );
  }

  /** Reports for the topics this moderator covers (admins see everything). */
  async queue(actor: AuthenticatedUser, query: {
    topicId?: string; status?: ReportStatus; reason?: string; limit: number; offset: number;
  }) {
    const isAdmin = actor.permissions?.includes(AdminPermission.REPORT_READ);
    let topicIds: string[] | null = null;

    if (!isAdmin) {
      const assignments = await this.moderators.listForUser(actor.id);
      const moderated = assignments
        .filter((a) => a.permissions.includes(ModeratorPermission.MANAGE_REPORTS))
        .map((a) => a.topicId);
      if (!moderated.length) throw ApiError.forbidden('moderation.forbidden');
      topicIds = moderated;
    }
    if (query.topicId) {
      if (topicIds && !topicIds.includes(query.topicId)) throw ApiError.forbidden('moderation.forbidden');
      topicIds = [query.topicId];
    }

    const qb = this.reports
      .createQueryBuilder('r')
      .where('r.status = :status', { status: query.status ?? ReportStatus.PENDING });
    if (topicIds) qb.andWhere('r.topicId IN (:...topicIds)', { topicIds });
    if (query.reason) qb.andWhere('r.reason = :reason', { reason: query.reason });

    const [rows, total] = await qb
      .orderBy('r.createdAt', 'ASC')
      .take(query.limit)
      .skip(query.offset)
      .getManyAndCount();

    const items = await Promise.all(rows.map(async (report) => ({
      ...report,
      preview: await this.preview(report.targetType, report.targetId),
    })));
    return page(items, query.limit, query.offset, total);
  }

  private async preview(targetType: TargetType, targetId: string) {
    if (targetType === TargetType.POST) {
      const post = await this.posts.findOne({ where: { id: targetId } });
      return post && { kind: 'post', title: post.title, content: post.content, status: post.status };
    }
    if (targetType === TargetType.COMMENT) {
      const comment = await this.comments.findOne({ where: { id: targetId } });
      return comment && { kind: 'comment', content: comment.content, status: comment.status, postId: comment.postId };
    }
    const user = await this.users.findOne({ where: { id: targetId } });
    return user && { kind: 'user', username: user.username, status: user.status };
  }

  /** Sanction history for a user, used by moderators and by suggestNext. */
  async history(userId: string) {
    return this.actions.find({
      where: { targetUserId: userId, reversed: false },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  async suggestNext(userId: string): Promise<{ next: ModerationActionType; priorSanctions: number }> {
    const prior = await this.actions.count({
      where: { targetUserId: userId, action: In(LADDER), reversed: false },
    });
    return { next: LADDER[Math.min(prior, LADDER.length - 1)], priorSanctions: prior };
  }

  /** Applies a moderator/admin action and writes the audit row. */
  async act(actor: AuthenticatedUser, dto: ModerationActionDto): Promise<ModerationAction> {
    const target = await this.resolveTarget(dto.targetType, dto.targetId);
    const isAdmin = actor.permissions?.includes(AdminPermission.CONTENT_MANAGE)
      || actor.permissions?.includes(AdminPermission.USER_MANAGE);

    const required = this.permissionFor(dto.action);
    if (!isAdmin) {
      if (!target.topicId) throw ApiError.forbidden('moderation.forbidden');
      await this.moderators.assertCanModerate(actor, target.topicId, required);
    }

    await this.apply(dto, target, actor);

    const action = await this.actions.save(
      this.actions.create({
        actorId: actor.id,
        actorScope: isAdmin ? ActorScope.ADMIN : ActorScope.MODERATOR,
        action: dto.action,
        targetType: dto.targetType,
        targetId: dto.targetId,
        targetUserId: target.targetUserId,
        topicId: target.topicId,
        reportId: dto.reportId ?? null,
        reason: dto.reason ?? null,
        durationDays: dto.action === ModerationActionType.SUSPEND_USER ? dto.durationDays ?? 7 : null,
      }),
    );

    if (dto.reportId) {
      await this.reports.update(
        { id: dto.reportId },
        {
          status: ReportStatus.ACTIONED,
          resolvedById: actor.id,
          resolvedAt: new Date(),
          resolutionNote: dto.reason ?? null,
        },
      );
    }

    // The affected user always learns what happened and can appeal it.
    if (target.targetUserId && target.targetUserId !== actor.id) {
      await this.notifications.notify({
        userId: target.targetUserId,
        type: NotificationType.MOD_ACTION,
        targetType: dto.targetType,
        targetId: dto.targetId,
        data: { action: dto.action, actionId: action.id, reason: dto.reason, appealable: true },
      });
    }

    this.logger.log(`${actor.username} performed ${dto.action} on ${dto.targetType}:${dto.targetId}`);
    return action;
  }

  private permissionFor(action: ModerationActionType): ModeratorPermission {
    switch (action) {
      case ModerationActionType.PIN_POST:
      case ModerationActionType.UNPIN_POST:
        return ModeratorPermission.PIN_POSTS;
      case ModerationActionType.SUSPEND_USER:
      case ModerationActionType.BAN_USER:
      case ModerationActionType.UNBAN_USER:
        return ModeratorPermission.SUSPEND_USERS;
      default:
        return ModeratorPermission.REMOVE_CONTENT;
    }
  }

  private async apply(dto: ModerationActionDto, target: ResolvedTarget, actor: AuthenticatedUser) {
    switch (dto.action) {
      case ModerationActionType.REMOVE_CONTENT:
        await this.setContentStatus(target, ContentStatus.REMOVED, dto.reason ?? null);
        break;
      case ModerationActionType.RESTORE_CONTENT:
        await this.setContentStatus(target, ContentStatus.PUBLISHED, null);
        break;
      case ModerationActionType.PIN_POST:
      case ModerationActionType.UNPIN_POST:
        if (!target.post) throw ApiError.notFound('post.not_found');
        target.post.pinned = dto.action === ModerationActionType.PIN_POST;
        await this.posts.save(target.post);
        break;
      case ModerationActionType.LOCK_POST:
        if (!target.post) throw ApiError.notFound('post.not_found');
        target.post.locked = !target.post.locked;
        await this.posts.save(target.post);
        break;
      case ModerationActionType.SUSPEND_USER: {
        const user = await this.requireUser(target.targetUserId);
        user.status = UserStatus.SUSPENDED;
        user.suspendedUntil = new Date(Date.now() + (dto.durationDays ?? 7) * 86_400_000);
        await this.users.save(user);
        break;
      }
      case ModerationActionType.BAN_USER: {
        const user = await this.requireUser(target.targetUserId);
        user.status = UserStatus.BANNED;
        user.suspendedUntil = null;
        await this.users.save(user);
        break;
      }
      case ModerationActionType.UNBAN_USER: {
        const user = await this.requireUser(target.targetUserId);
        user.status = UserStatus.ACTIVE;
        user.suspendedUntil = null;
        await this.users.save(user);
        break;
      }
      case ModerationActionType.WARN:
        break; // The notification below is the warning.
    }
  }

  private async requireUser(userId: string | null): Promise<User> {
    const user = userId ? await this.users.findOne({ where: { id: userId } }) : null;
    if (!user) throw ApiError.notFound('user.not_found');
    return user;
  }

  private async setContentStatus(target: ResolvedTarget, status: ContentStatus, reason: string | null) {
    if (target.post && !target.comment) {
      const wasPublished = target.post.status === ContentStatus.PUBLISHED;
      target.post.status = status;
      target.post.removalReason = reason;
      await this.posts.save(target.post);
      if (status === ContentStatus.REMOVED && wasPublished) await this.search.remove(target.post.id);
      return;
    }
    if (target.comment) {
      const wasPublished = target.comment.status === ContentStatus.PUBLISHED;
      target.comment.status = status;
      target.comment.removalReason = reason;
      await this.comments.save(target.comment);
      const delta = status === ContentStatus.REMOVED && wasPublished ? -1
        : status === ContentStatus.PUBLISHED && !wasPublished ? 1 : 0;
      if (delta) await this.postsService.incrementCommentCount(target.comment.postId, delta);
      return;
    }
    throw ApiError.notFound('post.not_found');
  }

  async resolveReport(actor: AuthenticatedUser, reportId: string, status: ReportStatus, note?: string) {
    const report = await this.reports.findOne({ where: { id: reportId } });
    if (!report) throw ApiError.notFound('moderation.report_not_found');
    if (!actor.permissions?.includes(AdminPermission.REPORT_MANAGE)) {
      if (!report.topicId) throw ApiError.forbidden('moderation.forbidden');
      await this.moderators.assertCanModerate(actor, report.topicId, ModeratorPermission.MANAGE_REPORTS);
    }
    report.status = status;
    report.resolvedById = actor.id;
    report.resolutionNote = note ?? null;
    report.resolvedAt = new Date();
    return this.reports.save(report);
  }

  async getAction(actionId: string): Promise<ModerationAction> {
    const action = await this.actions.findOne({ where: { id: actionId } });
    if (!action) throw ApiError.notFound('appeal.not_found');
    return action;
  }

  /** Undoes an action when an appeal is overturned. */
  async reverse(action: ModerationAction): Promise<void> {
    const target = await this.resolveTarget(action.targetType, action.targetId).catch(() => null);
    if (target) {
      if (action.action === ModerationActionType.REMOVE_CONTENT) {
        await this.setContentStatus(target, ContentStatus.PUBLISHED, null);
      }
      if (
        action.action === ModerationActionType.SUSPEND_USER
        || action.action === ModerationActionType.BAN_USER
      ) {
        const user = await this.requireUser(action.targetUserId);
        user.status = UserStatus.ACTIVE;
        user.suspendedUntil = null;
        await this.users.save(user);
      }
    }
    action.reversed = true;
    await this.actions.save(action);
  }
}

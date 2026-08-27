import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { AuthenticatedUser } from '../../common/decorators';
import {
  AdminPermission, AppealStatus, ModeratorPermission, NotificationType,
} from '../../common/enums';
import { page } from '../../common/pagination';
import { Appeal } from '../../database/entities';
import { NotificationsService } from '../notifications/notifications.service';
import { ModeratorsService } from '../topics/moderators.service';
import { DecideAppealDto } from './dto/moderation.dto';
import { ModerationService } from './moderation.service';

/**
 * Appeals (spec §4.6): filed within a set window, reviewed by a moderator other
 * than the one who acted, and escalated appeals are decided by a platform admin
 * whose word is final.
 */
@Injectable()
export class AppealsService {
  constructor(
    @InjectRepository(Appeal) private readonly appeals: Repository<Appeal>,
    private readonly moderation: ModerationService,
    private readonly moderators: ModeratorsService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  async create(user: AuthenticatedUser, actionId: string, message: string): Promise<Appeal> {
    const action = await this.moderation.getAction(actionId);
    if (action.targetUserId !== user.id) throw ApiError.forbidden('content.forbidden');

    const windowDays = this.config.get<number>('rules.appealWindowDays')!;
    if (action.createdAt.getTime() + windowDays * 86_400_000 < Date.now()) {
      throw ApiError.forbidden('appeal.window_closed', { windowDays });
    }

    const existing = await this.appeals.findOne({ where: { actionId, userId: user.id } });
    if (existing) throw ApiError.conflict('appeal.duplicate');

    return this.appeals.save(
      this.appeals.create({ actionId, userId: user.id, message: message.trim() }),
    );
  }

  async mine(userId: string, limit: number, offset: number) {
    const [items, total] = await this.appeals.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
    return page(items, limit, offset, total);
  }

  /** Queue for reviewers: their topics' open appeals, minus their own actions. */
  async queue(actor: AuthenticatedUser, limit: number, offset: number, escalatedOnly = false) {
    const isAdmin = actor.permissions?.includes(AdminPermission.APPEAL_DECIDE);
    const statuses = escalatedOnly ? [AppealStatus.ESCALATED] : [AppealStatus.OPEN, AppealStatus.ESCALATED];

    const rows = await this.appeals.find({
      where: { status: In(statuses) },
      order: { createdAt: 'ASC' },
      take: limit * 3,
      skip: offset,
    });

    const moderatedTopicIds = isAdmin ? null : (await this.moderators.listForUser(actor.id))
      .filter((a) => a.permissions.includes(ModeratorPermission.MANAGE_REPORTS))
      .map((a) => a.topicId);

    const visible: Array<Appeal & { action: unknown }> = [];
    for (const appeal of rows) {
      const action = await this.moderation.getAction(appeal.actionId).catch(() => null);
      if (!action) continue;
      if (!isAdmin) {
        // A moderator may never review an appeal against their own action.
        if (action.actorId === actor.id) continue;
        if (appeal.status === AppealStatus.ESCALATED) continue;
        if (!action.topicId || !moderatedTopicIds?.includes(action.topicId)) continue;
      }
      visible.push(Object.assign(appeal, { action }));
      if (visible.length >= limit) break;
    }
    return page(visible, limit, offset);
  }

  async decide(reviewer: AuthenticatedUser, appealId: string, dto: DecideAppealDto): Promise<Appeal> {
    const appeal = await this.appeals.findOne({ where: { id: appealId } });
    if (!appeal) throw ApiError.notFound('appeal.not_found');
    const action = await this.moderation.getAction(appeal.actionId);
    const isAdmin = reviewer.permissions?.includes(AdminPermission.APPEAL_DECIDE);

    if (!isAdmin) {
      if (action.actorId === reviewer.id) throw ApiError.forbidden('appeal.same_reviewer');
      if (appeal.status === AppealStatus.ESCALATED) throw ApiError.forbidden('admin.forbidden');
      if (!action.topicId) throw ApiError.forbidden('moderation.forbidden');
      await this.moderators.assertCanModerate(reviewer, action.topicId, ModeratorPermission.MANAGE_REPORTS);
    }

    if (dto.escalate && !isAdmin) {
      appeal.status = AppealStatus.ESCALATED;
      appeal.escalated = true;
      appeal.decisionNote = dto.note ?? null;
      return this.appeals.save(appeal);
    }

    appeal.status = dto.status === AppealStatus.OVERTURNED ? AppealStatus.OVERTURNED : AppealStatus.UPHELD;
    appeal.reviewerId = reviewer.id;
    appeal.decisionNote = dto.note ?? null;
    appeal.decidedAt = new Date();
    const saved = await this.appeals.save(appeal);

    if (saved.status === AppealStatus.OVERTURNED) await this.moderation.reverse(action);

    await this.notifications.notify({
      userId: appeal.userId,
      type: NotificationType.APPEAL_DECISION,
      targetType: action.targetType,
      targetId: action.targetId,
      data: { appealId: saved.id, status: saved.status, note: saved.decisionNote },
    });
    return saved;
  }
}

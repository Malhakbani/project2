import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { AuthenticatedUser } from '../../common/decorators';
import { AdminPermission, ModeratorPermission } from '../../common/enums';
import { ModeratorAssignment, Topic } from '../../database/entities';

/**
 * Authority for "may this person moderate here". A subtopic inherits its
 * parent's moderators, and platform content admins outrank both — anonymity
 * only works if the moderation chain above it is unambiguous (spec §4.6/§4.7).
 */
@Injectable()
export class ModeratorsService {
  constructor(
    @InjectRepository(ModeratorAssignment)
    private readonly assignments: Repository<ModeratorAssignment>,
    @InjectRepository(Topic) private readonly topics: Repository<Topic>,
  ) {}

  private async topicChain(topicId: string): Promise<string[]> {
    const topic = await this.topics.findOne({ where: { id: topicId } });
    if (!topic) throw ApiError.notFound('topic.not_found');
    return topic.parentTopicId ? [topic.id, topic.parentTopicId] : [topic.id];
  }

  async permissionsFor(userId: string, topicId: string): Promise<ModeratorPermission[]> {
    const chain = await this.topicChain(topicId);
    const rows = await this.assignments.find({ where: { userId, topicId: In(chain) } });
    return [...new Set(rows.flatMap((r) => r.permissions))];
  }

  async canModerate(
    user: AuthenticatedUser,
    topicId: string,
    permission: ModeratorPermission,
  ): Promise<boolean> {
    if (user.permissions?.includes(AdminPermission.CONTENT_MANAGE)) return true;
    return (await this.permissionsFor(user.id, topicId)).includes(permission);
  }

  async assertCanModerate(
    user: AuthenticatedUser,
    topicId: string,
    permission: ModeratorPermission,
  ): Promise<void> {
    if (!(await this.canModerate(user, topicId, permission))) {
      throw ApiError.forbidden('moderation.forbidden', { permission });
    }
  }

  async assign(input: {
    actor: AuthenticatedUser;
    topicId: string;
    userId: string;
    permissions: ModeratorPermission[];
  }): Promise<ModeratorAssignment> {
    await this.assertCanModerate(input.actor, input.topicId, ModeratorPermission.MANAGE_MODERATORS);
    const existing = await this.assignments.findOne({
      where: { userId: input.userId, topicId: input.topicId },
    });
    if (existing) {
      existing.permissions = input.permissions;
      return this.assignments.save(existing);
    }
    return this.assignments.save(
      this.assignments.create({
        userId: input.userId,
        topicId: input.topicId,
        permissions: input.permissions,
        assignedById: input.actor.id,
      }),
    );
  }

  async revoke(actor: AuthenticatedUser, topicId: string, userId: string): Promise<void> {
    await this.assertCanModerate(actor, topicId, ModeratorPermission.MANAGE_MODERATORS);
    await this.assignments.delete({ topicId, userId });
  }

  /** Admin/system grant that bypasses the moderator-managed check. */
  async grant(topicId: string, userId: string, permissions: ModeratorPermission[], grantedById?: string) {
    const existing = await this.assignments.findOne({ where: { userId, topicId } });
    if (existing) {
      existing.permissions = permissions;
      return this.assignments.save(existing);
    }
    return this.assignments.save(
      this.assignments.create({ userId, topicId, permissions, assignedById: grantedById ?? null }),
    );
  }

  async listForTopic(topicId: string) {
    return this.assignments.find({ where: { topicId }, relations: { user: true } });
  }

  async listForUser(userId: string) {
    return this.assignments.find({ where: { userId }, relations: { topic: true } });
  }
}

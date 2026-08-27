import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { AuthenticatedUser } from '../../common/decorators';
import {
  BadgeKind, ContentStatus, EntitlementType, Language, UserStatus,
} from '../../common/enums';
import { page } from '../../common/pagination';
import {
  Badge, Comment, Post, User, UserBadge, UserFollow,
} from '../../database/entities';
import { EntitlementsService } from '../entitlements/entitlements.service';
import { UsernameService } from './username.service';

export interface PublicProfile {
  id: string;
  username: string;
  bio: string | null;
  createdAt: Date;
  postKarma: number;
  commentKarma: number;
  status: UserStatus;
  badges: Array<{ key: string; kind: BadgeKind; nameAr: string; nameEn: string; iconRef: string | null }>;
  isFollowing?: boolean;
  followerCount: number;
  followingCount: number;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserFollow) private readonly follows: Repository<UserFollow>,
    @InjectRepository(UserBadge) private readonly userBadges: Repository<UserBadge>,
    @InjectRepository(Badge) private readonly badges: Repository<Badge>,
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    @InjectRepository(Comment) private readonly comments: Repository<Comment>,
    private readonly usernames: UsernameService,
    private readonly entitlements: EntitlementsService,
    private readonly config: ConfigService,
  ) {}

  async getById(id: string): Promise<User> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw ApiError.notFound('user.not_found');
    return user;
  }

  async getByUsername(username: string): Promise<User> {
    const user = await this.users.findOne({
      where: { usernameLower: this.usernames.normalize(username) },
    });
    if (!user) throw ApiError.notFound('user.not_found');
    return user;
  }

  /** The only shape a user object may take in a public response: no email. */
  async toPublicProfile(user: User, viewerId?: string): Promise<PublicProfile> {
    const [badgeRows, followerCount, followingCount, isFollowing] = await Promise.all([
      this.listBadges(user.id),
      this.follows.count({ where: { followedId: user.id } }),
      this.follows.count({ where: { followerId: user.id } }),
      viewerId
        ? this.follows.exists({ where: { followerId: viewerId, followedId: user.id } })
        : Promise.resolve(undefined),
    ]);

    return {
      id: user.id,
      username: user.username,
      bio: user.bio,
      createdAt: user.createdAt,
      postKarma: user.postKarma,
      commentKarma: user.commentKarma,
      status: user.status,
      badges: badgeRows,
      followerCount,
      followingCount,
      ...(isFollowing === undefined ? {} : { isFollowing }),
    };
  }

  /** Own-account view: adds the private fields the owner is allowed to see. */
  async toPrivateProfile(userId: string) {
    const user = await this.users.findOne({
      where: { id: userId },
      select: {
        id: true, username: true, email: true, languagePref: true, status: true,
        suspendedUntil: true, bio: true, postKarma: true, commentKarma: true,
        usernameChangeCount: true, usernameChangedAt: true, createdAt: true,
        pushEnabled: true, pushRepliesEnabled: true, pushMentionsEnabled: true,
        pushTrendingEnabled: true, pushModActionsEnabled: true,
      },
    });
    if (!user) throw ApiError.notFound('user.not_found');

    const quote = await this.quoteUsernameChange(user);
    return {
      ...(await this.toPublicProfile(user)),
      email: user.email,
      languagePref: user.languagePref,
      suspendedUntil: user.suspendedUntil,
      notifications: {
        push: user.pushEnabled,
        replies: user.pushRepliesEnabled,
        mentions: user.pushMentionsEnabled,
        trending: user.pushTrendingEnabled,
        modActions: user.pushModActionsEnabled,
      },
      usernameChange: quote,
    };
  }

  async listBadges(userId: string) {
    const owned = await this.userBadges.find({ where: { userId } });
    if (!owned.length) return [];
    const badges = await this.badges.find({ where: { id: In(owned.map((b) => b.badgeId)) } });
    return badges
      .filter((b) => b.active)
      .map((b) => ({
        key: b.key, kind: b.kind, nameAr: b.nameAr, nameEn: b.nameEn, iconRef: b.iconRef,
      }));
  }

  /**
   * What the next username change would cost. First change is free; every one
   * after needs a purchased credit, and a 30-day cooldown applies either way so
   * nobody can cycle identities to dodge a block (spec §4.1).
   */
  async quoteUsernameChange(user: User) {
    const cooldownDays = this.config.get<number>('rules.usernameChangeCooldownDays')!;
    const freeChanges = this.config.get<number>('rules.usernameFreeChanges')!;
    const nextAllowedAt = user.usernameChangedAt
      ? new Date(user.usernameChangedAt.getTime() + cooldownDays * 86_400_000)
      : null;
    const requiresPurchase = user.usernameChangeCount >= freeChanges;
    const credit = requiresPurchase
      ? await this.entitlements.findActive(user.id, EntitlementType.USERNAME_CHANGE)
      : null;

    return {
      changesUsed: user.usernameChangeCount,
      freeChanges,
      requiresPurchase,
      hasCredit: !!credit,
      cooldownDays,
      nextAllowedAt,
      onCooldown: !!nextAllowedAt && nextAllowedAt.getTime() > Date.now(),
    };
  }

  async changeUsername(userId: string, requested: string): Promise<User> {
    const user = await this.getById(userId);
    const quote = await this.quoteUsernameChange(user);
    if (quote.onCooldown) {
      throw ApiError.forbidden('user.username_cooldown', {
        nextAllowedAt: quote.nextAllowedAt?.toISOString(),
      });
    }

    const normalized = await this.usernames.assertAvailable(requested);

    if (quote.requiresPurchase) {
      const consumed = await this.entitlements.consume(user.id, EntitlementType.USERNAME_CHANGE);
      if (!consumed) {
        throw ApiError.paymentRequired('user.username_payment_required', {
          productId: 'sa.almajlis.app.username_change',
        });
      }
    }

    user.username = normalized;
    user.usernameLower = normalized;
    user.usernameChangeCount += 1;
    user.usernameChangedAt = new Date();
    return this.users.save(user);
  }

  async updateSettings(userId: string, dto: {
    languagePref?: Language;
    bio?: string | null;
    notifications?: Partial<{
      push: boolean; replies: boolean; mentions: boolean; trending: boolean; modActions: boolean;
    }>;
  }): Promise<User> {
    const user = await this.getById(userId);
    if (dto.languagePref) user.languagePref = dto.languagePref;
    if (dto.bio !== undefined) user.bio = dto.bio;
    const n = dto.notifications;
    if (n) {
      if (n.push !== undefined) user.pushEnabled = n.push;
      if (n.replies !== undefined) user.pushRepliesEnabled = n.replies;
      if (n.mentions !== undefined) user.pushMentionsEnabled = n.mentions;
      if (n.trending !== undefined) user.pushTrendingEnabled = n.trending;
      if (n.modActions !== undefined) user.pushModActionsEnabled = n.modActions;
    }
    return this.users.save(user);
  }

  async follow(followerId: string, followedId: string): Promise<{ following: true }> {
    if (followerId === followedId) throw new ApiError('user.cannot_follow_self');
    await this.getById(followedId);
    const existing = await this.follows.findOne({ where: { followerId, followedId } });
    if (!existing) await this.follows.save(this.follows.create({ followerId, followedId }));
    return { following: true };
  }

  async unfollow(followerId: string, followedId: string): Promise<{ following: false }> {
    await this.follows.delete({ followerId, followedId });
    return { following: false };
  }

  async listFollowing(userId: string): Promise<string[]> {
    const rows = await this.follows.find({ where: { followerId: userId } });
    return rows.map((r) => r.followedId);
  }

  async followers(userId: string, limit: number, offset: number) {
    const rows = await this.follows.find({
      where: { followedId: userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
    const users = rows.length
      ? await this.users.find({ where: { id: In(rows.map((r) => r.followerId)) } })
      : [];
    return page(await Promise.all(users.map((u) => this.toPublicProfile(u))), limit, offset);
  }

  async following(userId: string, limit: number, offset: number) {
    const rows = await this.follows.find({
      where: { followerId: userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
    const users = rows.length
      ? await this.users.find({ where: { id: In(rows.map((r) => r.followedId)) } })
      : [];
    return page(await Promise.all(users.map((u) => this.toPublicProfile(u))), limit, offset);
  }

  /** Post history for a profile. Removed content stays hidden from everyone but its author. */
  async history(userId: string, viewer: AuthenticatedUser | undefined, kind: 'posts' | 'comments', limit: number, offset: number) {
    const isSelf = viewer?.id === userId;
    const statuses = isSelf
      ? [ContentStatus.PUBLISHED, ContentStatus.REMOVED]
      : [ContentStatus.PUBLISHED];

    if (kind === 'posts') {
      const items = await this.posts.find({
        where: { authorId: userId, status: In(statuses) },
        order: { createdAt: 'DESC' },
        take: limit,
        skip: offset,
        relations: { topic: true },
      });
      return page(items, limit, offset);
    }
    const items = await this.comments.find({
      where: { authorId: userId, status: In(statuses) },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
    return page(items, limit, offset);
  }

  /** Karma is denormalised onto the user row; votes call this. */
  async addKarma(userId: string, kind: 'post' | 'comment', delta: number): Promise<void> {
    if (!delta) return;
    const column = kind === 'post' ? 'postKarma' : 'commentKarma';
    await this.users.increment({ id: userId }, column, delta);
  }
}

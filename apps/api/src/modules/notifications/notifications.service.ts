import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { NotificationType, TargetType } from '../../common/enums';
import { page } from '../../common/pagination';
import { DeviceToken, Notification, User } from '../../database/entities';
import { PushService } from '../../providers/push.service';

interface NotifyInput {
  userId: string;
  type: NotificationType;
  actorId?: string;
  targetType?: TargetType;
  targetId?: string;
  data?: Record<string, unknown>;
  /** Arguments interpolated into the client-side localisation string. */
  locArgs?: string[];
}

/** Maps a notification type to the per-user preference that can silence it. */
const PREFERENCE_KEY: Record<NotificationType, keyof User | null> = {
  [NotificationType.POST_REPLY]: 'pushRepliesEnabled',
  [NotificationType.COMMENT_REPLY]: 'pushRepliesEnabled',
  [NotificationType.MENTION]: 'pushMentionsEnabled',
  [NotificationType.TOPIC_TRENDING]: 'pushTrendingEnabled',
  [NotificationType.MOD_ACTION]: 'pushModActionsEnabled',
  [NotificationType.APPEAL_DECISION]: 'pushModActionsEnabled',
  [NotificationType.NEW_FOLLOWER]: null,
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    @InjectRepository(DeviceToken) private readonly devices: Repository<DeviceToken>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly push: PushService,
  ) {}

  /**
   * Writes the inbox row, then fans out to APNs. Push failures are logged and
   * swallowed: a dropped notification must never fail the action that caused it.
   */
  async notify(input: NotifyInput): Promise<Notification | null> {
    if (input.actorId && input.actorId === input.userId) return null; // no self-pings

    const notification = await this.notifications.save(
      this.notifications.create({
        userId: input.userId,
        type: input.type,
        actorId: input.actorId ?? null,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        data: input.data ?? null,
      }),
    );

    void this.deliver(notification, input.locArgs ?? []).catch((err) =>
      this.logger.warn(`Push delivery failed: ${err.message}`),
    );
    return notification;
  }

  private async deliver(notification: Notification, locArgs: string[]): Promise<void> {
    const user = await this.users.findOne({ where: { id: notification.userId } });
    if (!user?.pushEnabled) return;
    const prefKey = PREFERENCE_KEY[notification.type];
    if (prefKey && user[prefKey] === false) return;

    const tokens = await this.devices.find({ where: { userId: notification.userId } });
    if (!tokens.length) return;

    const unread = await this.notifications.count({
      where: { userId: notification.userId, readAt: IsNull() },
    });

    await this.push.sendToTokens(tokens.map((t) => t.token), {
      titleLocKey: `push.${notification.type}.title`,
      bodyLocKey: `push.${notification.type}.body`,
      locArgs,
      badge: unread,
      threadId: notification.targetId ?? notification.type,
      data: {
        notificationId: notification.id,
        type: notification.type,
        targetType: notification.targetType,
        targetId: notification.targetId,
        ...(notification.data ?? {}),
      },
    });
  }

  /** @username mentions in post/comment bodies (spec §4.5). */
  async notifyMentions(input: {
    content: string;
    actorId: string;
    actorUsername: string;
    targetType: TargetType;
    targetId: string;
    postId?: string;
  }): Promise<void> {
    const handles = [...new Set(
      [...input.content.matchAll(/@([a-z0-9_]{3,20})/gi)].map((m) => m[1].toLowerCase()),
    )].slice(0, 10);
    if (!handles.length) return;

    const mentioned = await this.users.find({ where: { usernameLower: In(handles) } });
    await Promise.all(mentioned.map((user) =>
      this.notify({
        userId: user.id,
        type: NotificationType.MENTION,
        actorId: input.actorId,
        targetType: input.targetType,
        targetId: input.targetId,
        data: { postId: input.postId },
        locArgs: [input.actorUsername],
      })));
  }

  async registerDevice(userId: string, token: string, platform: string, locale: string) {
    const existing = await this.devices.findOne({ where: { token } });
    if (existing) {
      existing.userId = userId;
      existing.locale = locale;
      existing.lastSeenAt = new Date();
      return this.devices.save(existing);
    }
    return this.devices.save(
      this.devices.create({ userId, token, platform, locale, lastSeenAt: new Date() }),
    );
  }

  async unregisterDevice(userId: string, token: string) {
    await this.devices.delete({ userId, token });
  }

  async list(userId: string, limit: number, offset: number) {
    const [items, total] = await this.notifications.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
    return page(items, limit, offset, total);
  }

  async unreadCount(userId: string): Promise<number> {
    return this.notifications.count({ where: { userId, readAt: IsNull() } });
  }

  async markRead(userId: string, ids?: string[]) {
    const where = ids?.length
      ? { userId, id: In(ids), readAt: IsNull() }
      : { userId, readAt: IsNull() };
    await this.notifications.update(where, { readAt: new Date() });
    return { unread: await this.unreadCount(userId) };
  }
}

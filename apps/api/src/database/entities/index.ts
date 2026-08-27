export * from './user.entity';
export * from './auth.entity';
export * from './topic.entity';
export * from './content.entity';
export * from './moderation.entity';
export * from './platform.entity';

import { OtpCode, Session } from './auth.entity';
import { Comment, Post, Vote } from './content.entity';
import { Appeal, ModerationAction, Report } from './moderation.entity';
import {
  AdminAssignment, Badge, DeviceToken, Entitlement, Notification, UserBadge,
} from './platform.entity';
import { ModeratorAssignment, Topic, TopicFollow, UserFollow } from './topic.entity';
import { User } from './user.entity';

export const ENTITIES = [
  User, OtpCode, Session,
  Topic, TopicFollow, UserFollow, ModeratorAssignment,
  Post, Comment, Vote,
  Report, ModerationAction, Appeal,
  AdminAssignment, Badge, UserBadge, Entitlement, DeviceToken, Notification,
];

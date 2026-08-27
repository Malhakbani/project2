/** Shared vocabulary for the whole API. Stored as varchar so the same
 *  entities run on PostgreSQL (production) and SQLite (tests). */

export enum Language {
  AR = 'ar',
  EN = 'en',
}

export enum UserStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  BANNED = 'banned',
  DELETED = 'deleted',
}

export enum ContentStatus {
  PUBLISHED = 'published',
  REMOVED = 'removed',
  DELETED = 'deleted',
}

export enum PostType {
  TEXT = 'text',
  LINK = 'link',
  IMAGE = 'image',
}

/** Comments carry the same content types as posts (spec §4.3). */
export enum CommentType {
  TEXT = 'text',
  LINK = 'link',
  IMAGE = 'image',
}

export enum TargetType {
  POST = 'post',
  COMMENT = 'comment',
  USER = 'user',
}

export enum TopicStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

/** Per-topic moderator capabilities (spec §4.6). */
export enum ModeratorPermission {
  REMOVE_CONTENT = 'remove_content',
  PIN_POSTS = 'pin_posts',
  MANAGE_SUBTOPICS = 'manage_subtopics',
  MANAGE_REPORTS = 'manage_reports',
  SUSPEND_USERS = 'suspend_users',
  MANAGE_MODERATORS = 'manage_moderators',
}

/** Platform-level roles for the internal admin platform (spec §4.7). */
export enum AdminRole {
  SUPER_ADMIN = 'super_admin',
  CONTENT_ADMIN = 'content_admin',
  USER_ADMIN = 'user_admin',
  SUPPORT = 'support',
  ANALYST = 'analyst',
}

/** Fine-grained permissions the RBAC layer actually checks. */
export enum AdminPermission {
  ADMIN_PANEL_ACCESS = 'admin.panel.access',
  USER_READ = 'user.read',
  USER_MANAGE = 'user.manage',
  CONTENT_READ = 'content.read',
  CONTENT_MANAGE = 'content.manage',
  TOPIC_MANAGE = 'topic.manage',
  MODERATOR_MANAGE = 'moderator.manage',
  REPORT_READ = 'report.read',
  REPORT_MANAGE = 'report.manage',
  APPEAL_DECIDE = 'appeal.decide',
  BADGE_MANAGE = 'badge.manage',
  ADMIN_MANAGE = 'admin.manage',
  METRICS_READ = 'metrics.read',
}

export const ADMIN_ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  [AdminRole.SUPER_ADMIN]: Object.values(AdminPermission),
  [AdminRole.CONTENT_ADMIN]: [
    AdminPermission.ADMIN_PANEL_ACCESS,
    AdminPermission.CONTENT_READ,
    AdminPermission.CONTENT_MANAGE,
    AdminPermission.TOPIC_MANAGE,
    AdminPermission.MODERATOR_MANAGE,
    AdminPermission.REPORT_READ,
    AdminPermission.REPORT_MANAGE,
    AdminPermission.APPEAL_DECIDE,
    AdminPermission.METRICS_READ,
    AdminPermission.USER_READ,
  ],
  [AdminRole.USER_ADMIN]: [
    AdminPermission.ADMIN_PANEL_ACCESS,
    AdminPermission.USER_READ,
    AdminPermission.USER_MANAGE,
    AdminPermission.REPORT_READ,
    AdminPermission.REPORT_MANAGE,
    AdminPermission.APPEAL_DECIDE,
    AdminPermission.BADGE_MANAGE,
    AdminPermission.METRICS_READ,
  ],
  [AdminRole.SUPPORT]: [
    AdminPermission.ADMIN_PANEL_ACCESS,
    AdminPermission.USER_READ,
    AdminPermission.CONTENT_READ,
    AdminPermission.REPORT_READ,
  ],
  [AdminRole.ANALYST]: [
    AdminPermission.ADMIN_PANEL_ACCESS,
    AdminPermission.METRICS_READ,
    AdminPermission.CONTENT_READ,
  ],
};

/** Report reasons map 1:1 to the "removed on sight" policy list (spec §4.6). */
export enum ReportReason {
  ILLEGAL = 'illegal',
  HARASSMENT = 'harassment',
  HATE_SPEECH = 'hate_speech',
  SPAM = 'spam',
  SEXUAL_CONTENT = 'sexual_content',
  DOXXING = 'doxxing',
  MISINFORMATION = 'misinformation',
  OTHER = 'other',
}

export enum ReportStatus {
  PENDING = 'pending',
  IN_REVIEW = 'in_review',
  ACTIONED = 'actioned',
  DISMISSED = 'dismissed',
}

/** Escalation ladder: warning + removal -> temporary suspension -> permanent ban. */
export enum ModerationActionType {
  WARN = 'warn',
  REMOVE_CONTENT = 'remove_content',
  RESTORE_CONTENT = 'restore_content',
  PIN_POST = 'pin_post',
  UNPIN_POST = 'unpin_post',
  SUSPEND_USER = 'suspend_user',
  BAN_USER = 'ban_user',
  UNBAN_USER = 'unban_user',
  LOCK_POST = 'lock_post',
}

export enum ActorScope {
  MODERATOR = 'moderator',
  ADMIN = 'admin',
  SYSTEM = 'system',
}

export enum AppealStatus {
  OPEN = 'open',
  UPHELD = 'upheld',
  OVERTURNED = 'overturned',
  ESCALATED = 'escalated',
}

export enum NotificationType {
  POST_REPLY = 'post_reply',
  COMMENT_REPLY = 'comment_reply',
  MENTION = 'mention',
  TOPIC_TRENDING = 'topic_trending',
  MOD_ACTION = 'mod_action',
  NEW_FOLLOWER = 'new_follower',
  APPEAL_DECISION = 'appeal_decision',
}

/** Badges are open-ended from day one; zero cosmetic badges ship in v1 (spec §8). */
export enum BadgeKind {
  TRUST = 'trust',
  COSMETIC = 'cosmetic',
  ACHIEVEMENT = 'achievement',
}

export enum EntitlementType {
  USERNAME_CHANGE = 'username_change',
  PREMIUM = 'premium',
  BADGE = 'badge',
}

export enum EntitlementStatus {
  ACTIVE = 'active',
  CONSUMED = 'consumed',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

export enum EntitlementSource {
  IAP = 'iap',
  GRANT = 'grant',
  PROMO = 'promo',
}

export enum FeedSort {
  HOT = 'hot',
  NEW = 'new',
  TOP = 'top',
}

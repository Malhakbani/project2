export type AdminRole = 'super_admin' | 'content_admin' | 'user_admin' | 'support' | 'analyst';

export type AdminPermission =
  | 'admin.panel.access' | 'user.read' | 'user.manage' | 'content.read' | 'content.manage'
  | 'topic.manage' | 'moderator.manage' | 'report.read' | 'report.manage' | 'appeal.decide'
  | 'badge.manage' | 'admin.manage' | 'metrics.read';

export interface AdminSession {
  id: string;
  username: string;
  roles: AdminRole[];
  permissions: AdminPermission[];
}

export interface Metrics {
  users: { total: number; newThisWeek: number; suspended: number; banned: number };
  content: { posts: number; postsToday: number; comments: number; commentsToday: number };
  trustAndSafety: { pendingReports: number; openAppeals: number };
}

export interface Paged<T> {
  items: T[];
  total?: number;
  nextOffset: number | null;
}

export interface AdminUser {
  id: string;
  username: string;
  status: 'active' | 'suspended' | 'banned' | 'deleted';
  suspendedUntil: string | null;
  languagePref: 'ar' | 'en';
  postKarma: number;
  commentKarma: number;
  usernameChangeCount: number;
  createdAt: string;
  lastActiveAt: string | null;
  email?: string;
  bio?: string | null;
  counts?: { posts: number; comments: number };
  adminRoles?: AdminRole[];
}

export interface AdminPost {
  id: string;
  title: string;
  content: string | null;
  status: string;
  type: string;
  score: number;
  commentCount: number;
  createdAt: string;
  author: { id: string; username: string } | null;
  topic: { id: string; slug: string; nameAr: string; nameEn: string } | null;
}

export interface AdminComment {
  id: string;
  postId: string;
  content: string;
  status: string;
  score: number;
  createdAt: string;
  author: { id: string; username: string } | null;
}

export interface Report {
  id: string;
  targetType: 'post' | 'comment' | 'user';
  targetId: string;
  topicId: string | null;
  targetUserId: string | null;
  reason: string;
  details: string | null;
  status: string;
  createdAt: string;
  preview?: Record<string, string> | null;
}

export interface Appeal {
  id: string;
  actionId: string;
  userId: string;
  message: string;
  status: string;
  escalated: boolean;
  createdAt: string;
  action?: {
    id: string; action: string; targetType: string; targetId: string;
    reason: string | null; actorId: string; createdAt: string;
  };
}

export interface Topic {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  parentTopicId: string | null;
  status: string;
  followerCount: number;
  postCount: number;
}

export interface Badge {
  id: string;
  key: string;
  nameAr: string;
  nameEn: string;
  kind: 'trust' | 'cosmetic' | 'achievement';
  iconRef: string | null;
  active: boolean;
}

export interface StaffMember {
  userId: string;
  username: string;
  roles: AdminRole[];
  permissions: AdminPermission[];
}

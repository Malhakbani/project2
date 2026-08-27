import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, MoreThan, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { AuthenticatedUser } from '../../common/decorators';
import {
  ADMIN_ROLE_PERMISSIONS, AdminRole, AppealStatus, ContentStatus,
  ReportStatus, UserStatus,
} from '../../common/enums';
import { page } from '../../common/pagination';
import {
  AdminAssignment, Appeal, Badge, Comment, Post, Report, User, UserBadge,
} from '../../database/entities';
import { AdminContentQuery, AdminUserQuery, CreateBadgeDto } from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    @InjectRepository(Comment) private readonly comments: Repository<Comment>,
    @InjectRepository(Report) private readonly reports: Repository<Report>,
    @InjectRepository(Appeal) private readonly appeals: Repository<Appeal>,
    @InjectRepository(AdminAssignment) private readonly assignments: Repository<AdminAssignment>,
    @InjectRepository(Badge) private readonly badges: Repository<Badge>,
    @InjectRepository(UserBadge) private readonly userBadges: Repository<UserBadge>,
  ) {}

  /** Dashboard tiles for the admin platform home. */
  async metrics() {
    const dayAgo = new Date(Date.now() - 86_400_000);
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);

    const [
      totalUsers, newUsersWeek, activeSuspensions, bans,
      totalPosts, postsToday, totalComments, commentsToday,
      pendingReports, openAppeals,
    ] = await Promise.all([
      this.users.count(),
      this.users.count({ where: { createdAt: MoreThan(weekAgo) } }),
      this.users.count({ where: { status: UserStatus.SUSPENDED } }),
      this.users.count({ where: { status: UserStatus.BANNED } }),
      this.posts.count({ where: { status: ContentStatus.PUBLISHED } }),
      this.posts.count({ where: { createdAt: MoreThan(dayAgo) } }),
      this.comments.count({ where: { status: ContentStatus.PUBLISHED } }),
      this.comments.count({ where: { createdAt: MoreThan(dayAgo) } }),
      this.reports.count({ where: { status: ReportStatus.PENDING } }),
      this.appeals.count({ where: { status: In([AppealStatus.OPEN, AppealStatus.ESCALATED]) } }),
    ]);

    return {
      users: { total: totalUsers, newThisWeek: newUsersWeek, suspended: activeSuspensions, banned: bans },
      content: { posts: totalPosts, postsToday, comments: totalComments, commentsToday },
      trustAndSafety: { pendingReports, openAppeals },
    };
  }

  async listUsers(query: AdminUserQuery) {
    const qb = this.users.createQueryBuilder('u');
    if (query.status) qb.where('u.status = :status', { status: query.status });
    if (query.q) {
      qb.andWhere(new Brackets((w) => {
        w.where('u.usernameLower LIKE :q', { q: `%${query.q!.toLowerCase()}%` })
          .orWhere('u.email LIKE :q', { q: `%${query.q!.toLowerCase()}%` });
      }));
    }
    const [rows, total] = await qb
      .orderBy('u.createdAt', 'DESC')
      .take(query.limit)
      .skip(query.offset)
      .getManyAndCount();

    return page(rows.map((u) => this.adminUserView(u)), query.limit!, query.offset!, total);
  }

  /**
   * Admin-facing user view. Email is included here — and only here — because
   * user administration needs it; it never appears on a public surface (spec §5).
   */
  private adminUserView(user: User) {
    return {
      id: user.id,
      username: user.username,
      status: user.status,
      suspendedUntil: user.suspendedUntil,
      languagePref: user.languagePref,
      postKarma: user.postKarma,
      commentKarma: user.commentKarma,
      usernameChangeCount: user.usernameChangeCount,
      createdAt: user.createdAt,
      lastActiveAt: user.lastActiveAt,
    };
  }

  async getUser(id: string) {
    const user = await this.users.findOne({
      where: { id },
      select: {
        id: true, username: true, email: true, status: true, suspendedUntil: true,
        languagePref: true, postKarma: true, commentKarma: true, bio: true,
        usernameChangeCount: true, usernameChangedAt: true, createdAt: true, lastActiveAt: true,
      },
    });
    if (!user) throw ApiError.notFound('user.not_found');
    const [posts, comments, roles] = await Promise.all([
      this.posts.count({ where: { authorId: id } }),
      this.comments.count({ where: { authorId: id } }),
      this.assignments.find({ where: { userId: id } }),
    ]);
    return {
      ...this.adminUserView(user as User),
      email: user.email,
      bio: user.bio,
      counts: { posts, comments },
      adminRoles: roles.map((r) => r.role),
    };
  }

  async listContent(kind: 'posts' | 'comments', query: AdminContentQuery) {
    if (kind === 'posts') {
      const qb = this.posts.createQueryBuilder('p')
        .leftJoinAndSelect('p.topic', 'topic')
        .leftJoinAndSelect('p.author', 'author');
      if (query.status) qb.andWhere('p.status = :status', { status: query.status });
      if (query.topicId) qb.andWhere('p.topicId = :topicId', { topicId: query.topicId });
      if (query.q) qb.andWhere('(p.title LIKE :q OR p.content LIKE :q)', { q: `%${query.q}%` });
      const [rows, total] = await qb.orderBy('p.createdAt', 'DESC')
        .take(query.limit).skip(query.offset).getManyAndCount();
      return page(rows.map((p) => ({
        id: p.id, title: p.title, content: p.content, status: p.status, type: p.type,
        score: p.score, commentCount: p.commentCount, createdAt: p.createdAt,
        author: p.author && { id: p.author.id, username: p.author.username },
        topic: p.topic && { id: p.topic.id, slug: p.topic.slug, nameAr: p.topic.nameAr, nameEn: p.topic.nameEn },
      })), query.limit!, query.offset!, total);
    }

    const qb = this.comments.createQueryBuilder('c').leftJoinAndSelect('c.author', 'author');
    if (query.status) qb.andWhere('c.status = :status', { status: query.status });
    if (query.q) qb.andWhere('c.content LIKE :q', { q: `%${query.q}%` });
    const [rows, total] = await qb.orderBy('c.createdAt', 'DESC')
      .take(query.limit).skip(query.offset).getManyAndCount();
    return page(rows.map((c) => ({
      id: c.id, postId: c.postId, content: c.content, status: c.status,
      score: c.score, createdAt: c.createdAt,
      author: c.author && { id: c.author.id, username: c.author.username },
    })), query.limit!, query.offset!, total);
  }

  // --- RBAC administration -------------------------------------------------

  async listStaff() {
    const rows = await this.assignments.find();
    const users = rows.length
      ? await this.users.find({ where: { id: In(rows.map((r) => r.userId)) } })
      : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    const grouped = new Map<string, { userId: string; username: string; roles: AdminRole[] }>();
    for (const row of rows) {
      const entry = grouped.get(row.userId) ?? {
        userId: row.userId,
        username: byId.get(row.userId)?.username ?? 'unknown',
        roles: [],
      };
      entry.roles.push(row.role);
      grouped.set(row.userId, entry);
    }
    return {
      items: [...grouped.values()].map((entry) => ({
        ...entry,
        permissions: [...new Set(entry.roles.flatMap((r) => ADMIN_ROLE_PERMISSIONS[r] ?? []))],
      })),
      roles: Object.entries(ADMIN_ROLE_PERMISSIONS).map(([role, permissions]) => ({ role, permissions })),
    };
  }

  async grantRole(actor: AuthenticatedUser, userId: string, role: AdminRole) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw ApiError.notFound('user.not_found');
    const existing = await this.assignments.findOne({ where: { userId, role } });
    if (existing) return existing;
    return this.assignments.save(
      this.assignments.create({ userId, role, grantedById: actor.id }),
    );
  }

  async revokeRole(actor: AuthenticatedUser, userId: string, role: AdminRole) {
    if (role === AdminRole.SUPER_ADMIN) {
      const remaining = await this.assignments.count({ where: { role: AdminRole.SUPER_ADMIN } });
      // Never let the platform end up with no super admin.
      if (remaining <= 1) throw ApiError.forbidden('admin.forbidden', { reason: 'last_super_admin' });
    }
    await this.assignments.delete({ userId, role });
    return { ok: true };
  }

  // --- Badges --------------------------------------------------------------

  async listBadges() {
    return { items: await this.badges.find({ order: { createdAt: 'ASC' } }) };
  }

  async createBadge(dto: CreateBadgeDto) {
    return this.badges.save(this.badges.create({
      key: dto.key,
      nameAr: dto.nameAr,
      nameEn: dto.nameEn,
      kind: dto.kind,
      descriptionAr: dto.descriptionAr ?? null,
      descriptionEn: dto.descriptionEn ?? null,
      iconRef: dto.iconRef ?? null,
      active: dto.active ?? true,
    }));
  }

  async grantBadge(actor: AuthenticatedUser, userId: string, badgeId: string) {
    const badge = await this.badges.findOne({ where: { id: badgeId } });
    if (!badge) throw ApiError.notFound('badge.not_found');
    const existing = await this.userBadges.findOne({ where: { userId, badgeId } });
    if (existing) return existing;
    return this.userBadges.save(
      this.userBadges.create({ userId, badgeId, grantedById: actor.id }),
    );
  }

  async revokeBadge(userId: string, badgeId: string) {
    await this.userBadges.delete({ userId, badgeId });
    return { ok: true };
  }
}

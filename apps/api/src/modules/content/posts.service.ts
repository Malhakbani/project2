import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { AuthenticatedUser } from '../../common/decorators';
import {
  ContentStatus, FeedSort, PostType, TargetType, TopicStatus,
} from '../../common/enums';
import { page } from '../../common/pagination';
import { hotScore } from '../../common/ranking';
import { Post, Topic, User } from '../../database/entities';
import { CacheService } from '../../providers/cache.service';
import { SearchService } from '../../providers/search.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TopicsService } from '../topics/topics.service';
import { CreatePostDto, ListPostsQuery, UpdatePostDto } from './dto/content.dto';
import { VotesService } from './votes.service';

export interface PostView {
  id: string;
  type: PostType;
  title: string;
  content: string | null;
  url: string | null;
  imageUrl: string | null;
  status: ContentStatus;
  pinned: boolean;
  locked: boolean;
  score: number;
  commentCount: number;
  createdAt: Date;
  editedAt: Date | null;
  removalReason: string | null;
  author: { id: string; username: string } | null;
  topic: { id: string; slug: string; nameAr: string; nameEn: string };
  viewerVote: number;
}

export const trendingBucketKey = () => `trending:topics:${new Date().toISOString().slice(0, 13)}`;

@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    @InjectRepository(Topic) private readonly topics: Repository<Topic>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly topicsService: TopicsService,
    private readonly votes: VotesService,
    private readonly search: SearchService,
    private readonly cache: CacheService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(actor: AuthenticatedUser, dto: CreatePostDto): Promise<Post> {
    const topic = await this.topicsService.getById(dto.topicId);
    if (topic.status !== TopicStatus.ACTIVE) throw new ApiError('topic.archived');
    this.assertPayload(dto);

    const post = await this.posts.save(
      this.posts.create({
        topicId: topic.id,
        authorId: actor.id,
        type: dto.type,
        title: dto.title.trim(),
        content: dto.content?.trim() ?? null,
        url: dto.url ?? null,
        imageUrl: dto.imageUrl ?? null,
        hotScore: hotScore(0, new Date()),
      }),
    );

    await this.topicsService.incrementPostCount(topic.id, 1);
    await this.cache.bumpTrending(trendingBucketKey(), topic.id, 3);
    await this.search.upsert([{
      id: post.id,
      kind: 'post',
      title: post.title,
      content: post.content ?? '',
      topicId: topic.id,
      topicSlug: topic.slug,
      authorId: post.authorId,
      createdAt: post.createdAt.getTime(),
    }]);
    await this.notifications.notifyMentions({
      content: `${post.title} ${post.content ?? ''}`,
      actorId: actor.id,
      actorUsername: actor.username,
      targetType: TargetType.POST,
      targetId: post.id,
      postId: post.id,
    });

    return post;
  }

  /** Each post type carries different required fields (spec §4.3). */
  private assertPayload(dto: CreatePostDto): void {
    if (dto.type === PostType.LINK && !dto.url) throw new ApiError('post.invalid_payload');
    if (dto.type === PostType.IMAGE && !dto.imageUrl) throw new ApiError('post.invalid_payload');
    if (dto.type === PostType.TEXT && !dto.content?.trim()) throw new ApiError('post.invalid_payload');
  }

  async getEntity(id: string): Promise<Post> {
    const post = await this.posts.findOne({ where: { id }, relations: { topic: true, author: true } });
    if (!post || post.status === ContentStatus.DELETED) throw ApiError.notFound('post.not_found');
    return post;
  }

  async view(post: Post, viewerId?: string, viewerVote = 0): Promise<PostView> {
    const topic = post.topic ?? await this.topics.findOneOrFail({ where: { id: post.topicId } });
    const author = post.author ?? await this.users.findOne({ where: { id: post.authorId } });
    const removed = post.status === ContentStatus.REMOVED;
    const canSeeRemoved = viewerId === post.authorId;

    return {
      id: post.id,
      type: post.type,
      title: removed && !canSeeRemoved ? '' : post.title,
      content: removed && !canSeeRemoved ? null : post.content,
      url: removed && !canSeeRemoved ? null : post.url,
      imageUrl: removed && !canSeeRemoved ? null : post.imageUrl,
      status: post.status,
      pinned: post.pinned,
      locked: post.locked,
      score: post.score,
      commentCount: post.commentCount,
      createdAt: post.createdAt,
      editedAt: post.editedAt,
      removalReason: removed ? post.removalReason : null,
      author: author ? { id: author.id, username: author.username } : null,
      topic: { id: topic.id, slug: topic.slug, nameAr: topic.nameAr, nameEn: topic.nameEn },
      viewerVote,
    };
  }

  async viewMany(posts: Post[], viewerId?: string): Promise<PostView[]> {
    const votes = await this.votes.viewerVotes(viewerId, TargetType.POST, posts.map((p) => p.id));
    return Promise.all(posts.map((p) => this.view(p, viewerId, votes.get(p.id) ?? 0)));
  }

  async getById(id: string, viewerId?: string): Promise<PostView> {
    const post = await this.getEntity(id);
    const votes = await this.votes.viewerVotes(viewerId, TargetType.POST, [post.id]);
    return this.view(post, viewerId, votes.get(post.id) ?? 0);
  }

  /** Topic listing, honouring pinned posts and the requested sort. */
  async listByTopic(topicId: string, query: ListPostsQuery, viewerId?: string) {
    const topic = await this.topicsService.getById(topicId);
    const childIds = (await this.topics.find({ where: { parentTopicId: topic.id } })).map((t) => t.id);
    const topicIds = [topic.id, ...childIds];

    const qb = this.posts
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.topic', 'topic')
      .leftJoinAndSelect('p.author', 'author')
      .where('p.topicId IN (:...topicIds)', { topicIds })
      .andWhere('p.status = :status', { status: ContentStatus.PUBLISHED });

    this.applySort(qb, query);
    qb.take(query.limit).skip(query.offset);

    const rows = await qb.getMany();
    return page(await this.viewMany(rows, viewerId), query.limit!, query.offset!);
  }

  private applySort(qb: any, query: ListPostsQuery) {
    const sort = query.sort ?? FeedSort.HOT;
    qb.orderBy('p.pinned', 'DESC');
    if (sort === FeedSort.NEW) qb.addOrderBy('p.createdAt', 'DESC');
    else if (sort === FeedSort.TOP) {
      const since = new Date(Date.now() - (query.windowHours ?? 24 * 7) * 3600_000);
      qb.andWhere('p.createdAt >= :since', { since }).addOrderBy('p.score', 'DESC');
    } else qb.addOrderBy('p.hotScore', 'DESC');
    qb.addOrderBy('p.createdAt', 'DESC');
  }

  async update(actor: AuthenticatedUser, id: string, dto: UpdatePostDto): Promise<Post> {
    const post = await this.getEntity(id);
    if (post.authorId !== actor.id) throw ApiError.forbidden('content.forbidden');
    if (post.status !== ContentStatus.PUBLISHED) throw ApiError.forbidden('content.forbidden');
    if (dto.title) post.title = dto.title.trim();
    if (dto.content !== undefined) post.content = dto.content;
    post.editedAt = new Date();
    const saved = await this.posts.save(post);
    await this.search.upsert([{
      id: saved.id, kind: 'post', title: saved.title, content: saved.content ?? '',
      topicId: saved.topicId, authorId: saved.authorId,
    }]);
    return saved;
  }

  /** Author-initiated delete. Moderator removal is a different path (audited). */
  async remove(actor: AuthenticatedUser, id: string): Promise<void> {
    const post = await this.getEntity(id);
    if (post.authorId !== actor.id) throw ApiError.forbidden('content.forbidden');
    post.status = ContentStatus.DELETED;
    await this.posts.save(post);
    await this.topicsService.incrementPostCount(post.topicId, -1);
    await this.search.remove(post.id);
  }

  async incrementCommentCount(postId: string, delta: number) {
    if (delta > 0) await this.posts.increment({ id: postId }, 'commentCount', delta);
    else if (delta < 0) await this.posts.decrement({ id: postId }, 'commentCount', -delta);
  }

  /** Home feed: posts from followed topics and followed users (spec §4.2). */
  async feed(input: {
    topicIds: string[];
    authorIds: string[];
    query: ListPostsQuery;
    viewerId: string;
  }) {
    const { topicIds, authorIds, query, viewerId } = input;
    if (!topicIds.length && !authorIds.length) {
      return page<PostView>([], query.limit!, query.offset!);
    }

    const qb = this.posts
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.topic', 'topic')
      .leftJoinAndSelect('p.author', 'author')
      .where('p.status = :status', { status: ContentStatus.PUBLISHED });

    if (topicIds.length && authorIds.length) {
      qb.andWhere('(p.topicId IN (:...topicIds) OR p.authorId IN (:...authorIds))', { topicIds, authorIds });
    } else if (topicIds.length) {
      qb.andWhere('p.topicId IN (:...topicIds)', { topicIds });
    } else {
      qb.andWhere('p.authorId IN (:...authorIds)', { authorIds });
    }

    this.applySort(qb, query);
    qb.take(query.limit).skip(query.offset);

    const rows = await qb.getMany();
    return page(await this.viewMany(rows, viewerId), query.limit!, query.offset!);
  }

  /** "Top posts from followed topics" strip on the home explorer. */
  async topFromTopics(topicIds: string[], hours: number, limit: number, viewerId?: string) {
    if (!topicIds.length) return [];
    const rows = await this.posts.find({
      where: {
        topicId: In(topicIds),
        status: ContentStatus.PUBLISHED,
        createdAt: MoreThan(new Date(Date.now() - hours * 3600_000)),
      },
      order: { score: 'DESC', createdAt: 'DESC' },
      take: limit,
      relations: { topic: true, author: true },
    });
    return this.viewMany(rows, viewerId);
  }

  /** Fallback trending when Redis is off: most-discussed topics in the window. */
  async mostDiscussedTopicIds(hours: number, limit: number): Promise<Array<{ topicId: string; posts: number }>> {
    const rows = await this.posts
      .createQueryBuilder('p')
      .select('p.topicId', 'topicId')
      .addSelect('COUNT(*)', 'posts')
      .where('p.status = :status', { status: ContentStatus.PUBLISHED })
      .andWhere('p.createdAt >= :since', { since: new Date(Date.now() - hours * 3600_000) })
      .groupBy('p.topicId')
      .orderBy('posts', 'DESC')
      .limit(limit)
      .getRawMany();
    return rows.map((r) => ({ topicId: r.topicId, posts: Number(r.posts) }));
  }

  async searchFallback(query: string, limit: number, offset: number, viewerId?: string) {
    const rows = await this.posts
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.topic', 'topic')
      .leftJoinAndSelect('p.author', 'author')
      .where('p.status = :status', { status: ContentStatus.PUBLISHED })
      .andWhere('(p.title LIKE :q OR p.content LIKE :q)', { q: `%${query}%` })
      .orderBy('p.hotScore', 'DESC')
      .take(limit)
      .skip(offset)
      .getMany();
    return this.viewMany(rows, viewerId);
  }

  async byIds(ids: string[], viewerId?: string) {
    if (!ids.length) return [];
    const rows = await this.posts.find({
      where: { id: In(ids), status: ContentStatus.PUBLISHED },
      relations: { topic: true, author: true },
    });
    return this.viewMany(rows, viewerId);
  }

  /** Rebuilds decayed ranks; scheduled hourly in production. */
  async recomputeHotScores(sinceHours = 72): Promise<number> {
    const rows = await this.posts.find({
      where: {
        status: ContentStatus.PUBLISHED,
        createdAt: MoreThan(new Date(Date.now() - sinceHours * 3600_000)),
      },
    });
    for (const post of rows) post.hotScore = hotScore(post.score, post.createdAt);
    await this.posts.save(rows);
    return rows.length;
  }
}

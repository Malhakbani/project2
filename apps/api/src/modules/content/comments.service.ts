import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { AuthenticatedUser } from '../../common/decorators';
import {
  CommentType, ContentStatus, NotificationType, TargetType,
} from '../../common/enums';
import { Comment, Post, User } from '../../database/entities';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateCommentDto, UpdateCommentDto } from './dto/content.dto';
import { PostsService } from './posts.service';
import { VotesService } from './votes.service';

export interface CommentView {
  id: string;
  postId: string;
  parentCommentId: string | null;
  type: CommentType;
  content: string;
  url: string | null;
  imageUrl: string | null;
  status: ContentStatus;
  depth: number;
  score: number;
  replyCount: number;
  createdAt: Date;
  editedAt: Date | null;
  author: { id: string; username: string } | null;
  viewerVote: number;
  replies: CommentView[];
}

@Injectable()
export class CommentsService {
  constructor(
    @InjectRepository(Comment) private readonly comments: Repository<Comment>,
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly postsService: PostsService,
    private readonly votes: VotesService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  async create(actor: AuthenticatedUser, postId: string, dto: CreateCommentDto): Promise<Comment> {
    const post = await this.postsService.getEntity(postId);
    if (post.locked) throw ApiError.forbidden('post.locked');
    if (post.status !== ContentStatus.PUBLISHED) throw ApiError.notFound('post.not_found');

    let parent: Comment | null = null;
    let depth = 0;
    if (dto.parentCommentId) {
      parent = await this.comments.findOne({ where: { id: dto.parentCommentId, postId } });
      if (!parent) throw ApiError.notFound('comment.not_found');
      depth = parent.depth + 1;
      if (depth > this.config.get<number>('rules.maxCommentDepth')!) {
        throw new ApiError('comment.too_deep');
      }
    }

    const comment = await this.comments.save(
      this.comments.create({
        postId,
        parentCommentId: parent?.id ?? null,
        authorId: actor.id,
        type: dto.type ?? CommentType.TEXT,
        content: dto.content.trim(),
        url: dto.url ?? null,
        imageUrl: dto.imageUrl ?? null,
        depth,
      }),
    );

    await this.postsService.incrementCommentCount(postId, 1);
    if (parent) await this.comments.increment({ id: parent.id }, 'replyCount', 1);

    // Reply notifications: to the parent commenter, or the post author at depth 0.
    const recipientId = parent ? parent.authorId : post.authorId;
    await this.notifications.notify({
      userId: recipientId,
      type: parent ? NotificationType.COMMENT_REPLY : NotificationType.POST_REPLY,
      actorId: actor.id,
      targetType: TargetType.COMMENT,
      targetId: comment.id,
      data: { postId, postTitle: post.title },
      locArgs: [actor.username],
    });
    await this.notifications.notifyMentions({
      content: comment.content,
      actorId: actor.id,
      actorUsername: actor.username,
      targetType: TargetType.COMMENT,
      targetId: comment.id,
      postId,
    });

    return comment;
  }

  async getEntity(id: string): Promise<Comment> {
    const comment = await this.comments.findOne({ where: { id } });
    if (!comment || comment.status === ContentStatus.DELETED) {
      throw ApiError.notFound('comment.not_found');
    }
    return comment;
  }

  /**
   * Whole thread for a post, assembled in memory: one query for the comments,
   * one for the authors, one for the viewer's votes.
   */
  async thread(postId: string, viewerId?: string, limit = 200): Promise<CommentView[]> {
    await this.postsService.getEntity(postId);
    const rows = await this.comments.find({
      where: { postId, status: In([ContentStatus.PUBLISHED, ContentStatus.REMOVED]) },
      order: { score: 'DESC', createdAt: 'ASC' },
      take: limit,
    });
    if (!rows.length) return [];

    const authors = await this.users.find({ where: { id: In([...new Set(rows.map((r) => r.authorId))]) } });
    const authorById = new Map(authors.map((a) => [a.id, a]));
    const voteMap = await this.votes.viewerVotes(viewerId, TargetType.COMMENT, rows.map((r) => r.id));

    const views = new Map<string, CommentView>();
    for (const row of rows) {
      const author = authorById.get(row.authorId);
      const removed = row.status === ContentStatus.REMOVED;
      const hidden = removed && viewerId !== row.authorId;
      views.set(row.id, {
        id: row.id,
        postId: row.postId,
        parentCommentId: row.parentCommentId,
        type: row.type,
        content: hidden ? '' : row.content,
        url: hidden ? null : row.url,
        imageUrl: hidden ? null : row.imageUrl,
        status: row.status,
        depth: row.depth,
        score: row.score,
        replyCount: row.replyCount,
        createdAt: row.createdAt,
        editedAt: row.editedAt,
        author: hidden ? null : (author ? { id: author.id, username: author.username } : null),
        viewerVote: voteMap.get(row.id) ?? 0,
        replies: [],
      });
    }

    const roots: CommentView[] = [];
    for (const view of views.values()) {
      const parent = view.parentCommentId ? views.get(view.parentCommentId) : undefined;
      if (parent) parent.replies.push(view);
      else roots.push(view);
    }
    return roots;
  }

  async update(actor: AuthenticatedUser, id: string, dto: UpdateCommentDto): Promise<Comment> {
    const comment = await this.getEntity(id);
    if (comment.authorId !== actor.id) throw ApiError.forbidden('content.forbidden');
    if (comment.status !== ContentStatus.PUBLISHED) throw ApiError.forbidden('content.forbidden');
    comment.content = dto.content.trim();
    comment.editedAt = new Date();
    return this.comments.save(comment);
  }

  async remove(actor: AuthenticatedUser, id: string): Promise<void> {
    const comment = await this.getEntity(id);
    if (comment.authorId !== actor.id) throw ApiError.forbidden('content.forbidden');
    comment.status = ContentStatus.DELETED;
    await this.comments.save(comment);
    await this.postsService.incrementCommentCount(comment.postId, -1);
    if (comment.parentCommentId) {
      await this.comments.decrement({ id: comment.parentCommentId }, 'replyCount', 1);
    }
  }
}

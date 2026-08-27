import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { TargetType } from '../../common/enums';
import { hotScore } from '../../common/ranking';
import { Comment, Post, Vote } from '../../database/entities';
import { UsersService } from '../users/users.service';

@Injectable()
export class VotesService {
  constructor(
    @InjectRepository(Vote) private readonly votes: Repository<Vote>,
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    @InjectRepository(Comment) private readonly comments: Repository<Comment>,
    private readonly users: UsersService,
  ) {}

  /**
   * Upvote (+1), downvote (-1) or clear (0). Counters live on the post/comment
   * row so feeds never have to aggregate the votes table, and the author's
   * karma moves by the same delta.
   */
  async vote(userId: string, targetType: TargetType, targetId: string, value: number) {
    if (![1, 0, -1].includes(value)) throw new ApiError('vote.invalid_value');
    if (targetType === TargetType.USER) throw new ApiError('vote.invalid_value');

    const target = targetType === TargetType.POST
      ? await this.posts.findOne({ where: { id: targetId } })
      : await this.comments.findOne({ where: { id: targetId } });
    if (!target) throw ApiError.notFound(targetType === TargetType.POST ? 'post.not_found' : 'comment.not_found');

    const existing = await this.votes.findOne({ where: { userId, targetType, targetId } });
    const previous = existing?.value ?? 0;
    if (previous === value) {
      return this.state(target, previous);
    }

    if (value === 0) await this.votes.delete({ userId, targetType, targetId });
    else if (existing) {
      existing.value = value;
      await this.votes.save(existing);
    } else {
      await this.votes.save(this.votes.create({ userId, targetType, targetId, value }));
    }

    const upDelta = (value === 1 ? 1 : 0) - (previous === 1 ? 1 : 0);
    const downDelta = (value === -1 ? 1 : 0) - (previous === -1 ? 1 : 0);
    target.upvotes += upDelta;
    target.downvotes += downDelta;
    target.score = target.upvotes - target.downvotes;

    if (targetType === TargetType.POST) {
      const post = target as Post;
      post.hotScore = hotScore(post.score, post.createdAt);
      await this.posts.save(post);
    } else {
      await this.comments.save(target as Comment);
    }

    // Self-votes don't earn karma.
    if (target.authorId !== userId) {
      await this.users.addKarma(
        target.authorId,
        targetType === TargetType.POST ? 'post' : 'comment',
        value - previous,
      );
    }

    return this.state(target, value);
  }

  private state(target: Post | Comment, viewerVote: number) {
    return {
      score: target.score,
      upvotes: target.upvotes,
      downvotes: target.downvotes,
      viewerVote,
    };
  }

  /** Bulk lookup so a feed page costs one query for the viewer's vote state. */
  async viewerVotes(userId: string | undefined, targetType: TargetType, ids: string[]) {
    if (!userId || !ids.length) return new Map<string, number>();
    const rows = await this.votes.find({ where: { userId, targetType, targetId: In(ids) } });
    return new Map(rows.map((r) => [r.targetId, r.value]));
  }
}

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { FeedSort } from '../../common/enums';
import { Topic } from '../../database/entities';
import { CacheService } from '../../providers/cache.service';
import { ListPostsQuery } from '../content/dto/content.dto';
import { PostsService, trendingBucketKey } from '../content/posts.service';
import { TopicsService, TopicView } from '../topics/topics.service';
import { UsersService } from '../users/users.service';

@Injectable()
export class FeedService {
  constructor(
    @InjectRepository(Topic) private readonly topics: Repository<Topic>,
    private readonly posts: PostsService,
    private readonly topicsService: TopicsService,
    private readonly users: UsersService,
    private readonly cache: CacheService,
  ) {}

  /** Followed topics + followed users, merged into one ranked feed (spec §4.2). */
  async home(userId: string, query: ListPostsQuery) {
    const [topicIds, authorIds] = await Promise.all([
      this.topicsService.followedTopicIds(userId),
      this.users.listFollowing(userId),
    ]);
    return this.posts.feed({ topicIds, authorIds, query, viewerId: userId });
  }

  /** Signed-out / cold-start feed: the busiest topics, hot-sorted. */
  async discover(query: ListPostsQuery, viewerId?: string) {
    const topics = await this.topics.find({ order: { followerCount: 'DESC' }, take: 25 });
    return this.posts.feed({
      topicIds: topics.map((t) => t.id),
      authorIds: [],
      query,
      viewerId: viewerId ?? '',
    });
  }

  /**
   * The explorer screen in one round trip: followed topics, their top posts,
   * suggestions, and what's trending.
   */
  async explore(viewerId: string | undefined, limit: number) {
    const followedTopics = viewerId ? await this.topicsService.followedTopics(viewerId) : [];
    const [suggested, trending, topPosts] = await Promise.all([
      this.topicsService.suggestions(viewerId, limit),
      this.trendingTopics(limit, viewerId),
      viewerId
        ? this.posts.topFromTopics(followedTopics.map((t) => t.id), 24, limit, viewerId)
        : Promise.resolve([]),
    ]);
    return { followedTopics, topPosts, suggestedTopics: suggested, trendingTopics: trending };
  }

  /**
   * Trending = Redis activity counters when available, otherwise the
   * most-discussed topics of the last 24h straight from Postgres.
   */
  async trendingTopics(limit: number, viewerId?: string): Promise<TopicView[]> {
    const fromCache = await this.cache.topTrending(trendingBucketKey(), limit);
    const ids = fromCache.length
      ? fromCache.map((entry) => entry.member)
      : (await this.posts.mostDiscussedTopicIds(24, limit)).map((r) => r.topicId);

    if (!ids.length) {
      const fallback = await this.topics.find({ order: { postCount: 'DESC' }, take: limit });
      return Promise.all(fallback.map((t) => this.topicsService.view(t, viewerId)));
    }

    const topics = await this.topics.find({ where: { id: In(ids) } });
    const byId = new Map(topics.map((t) => [t.id, t]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean) as Topic[];
    return Promise.all(ordered.map((t) => this.topicsService.view(t, viewerId)));
  }

  async trendingPosts(limit: number, viewerId?: string) {
    return this.posts.feed({
      topicIds: (await this.topics.find({ order: { postCount: 'DESC' }, take: 50 })).map((t) => t.id),
      authorIds: [],
      query: { limit, offset: 0, sort: FeedSort.TOP, windowHours: 24 },
      viewerId: viewerId ?? '',
    });
  }
}

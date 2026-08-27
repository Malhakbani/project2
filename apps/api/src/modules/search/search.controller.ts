import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { OptionalUser, Public } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/decorators';
import { PaginationQuery } from '../../common/pagination';
import { SearchService } from '../../providers/search.service';
import { PostsService } from '../content/posts.service';
import { ListTopicsQuery } from '../topics/dto/topics.dto';
import { TopicsService } from '../topics/topics.service';

class SearchQuery extends PaginationQuery {
  @IsString() @MaxLength(200)
  q: string;

  @IsOptional() @IsIn(['post', 'topic', 'all'])
  kind?: 'post' | 'topic' | 'all';
}

@ApiTags('search')
@Controller('search')
export class SearchController {
  constructor(
    private readonly search: SearchService,
    private readonly posts: PostsService,
    private readonly topics: TopicsService,
  ) {}

  /**
   * Meilisearch when it's enabled (Arabic tokenisation out of the box, spec §6),
   * SQL LIKE otherwise — so search degrades rather than disappears.
   */
  @Public()
  @Get()
  async query(@Query() query: SearchQuery, @OptionalUser() viewer?: AuthenticatedUser) {
    const kind = query.kind ?? 'all';
    const limit = query.limit ?? 20;
    const offset = query.offset ?? 0;

    if (this.search.enabled) {
      const hits = await this.search.search(query.q, {
        kind: kind === 'all' ? undefined : kind,
        limit,
        offset,
      });
      const postIds = hits.filter((h) => h.kind === 'post').map((h) => h.id);
      const topicIds = hits.filter((h) => h.kind === 'topic').map((h) => h.id);
      const [posts, topics] = await Promise.all([
        this.posts.byIds(postIds, viewer?.id),
        Promise.all(topicIds.map(async (id) =>
          this.topics.view(await this.topics.getById(id), viewer?.id))),
      ]);
      return { engine: 'meilisearch', posts, topics };
    }

    const [posts, topics] = await Promise.all([
      kind === 'topic' ? [] : this.posts.searchFallback(query.q, limit, offset, viewer?.id),
      kind === 'post'
        ? { items: [] }
        : this.topics.list({ q: query.q, limit, offset } as ListTopicsQuery, viewer?.id),
    ]);
    return { engine: 'database', posts, topics: (topics as any).items ?? [] };
  }
}

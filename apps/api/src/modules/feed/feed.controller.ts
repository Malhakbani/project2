import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, OptionalUser, Public } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/decorators';
import { ListPostsQuery } from '../content/dto/content.dto';
import { FeedService } from './feed.service';

@ApiTags('feed')
@Controller('feed')
export class FeedController {
  constructor(private readonly feed: FeedService) {}

  @Get()
  home(@CurrentUser() user: AuthenticatedUser, @Query() query: ListPostsQuery) {
    return this.feed.home(user.id, query);
  }

  @Public()
  @Get('discover')
  discover(@Query() query: ListPostsQuery, @OptionalUser() viewer?: AuthenticatedUser) {
    return this.feed.discover(query, viewer?.id);
  }

  /** Everything the home explorer needs in a single request. */
  @Public()
  @Get('explore')
  explore(@Query() query: ListPostsQuery, @OptionalUser() viewer?: AuthenticatedUser) {
    return this.feed.explore(viewer?.id, query.limit ?? 10);
  }

  @Public()
  @Get('trending/topics')
  async trendingTopics(@Query() query: ListPostsQuery, @OptionalUser() viewer?: AuthenticatedUser) {
    return { items: await this.feed.trendingTopics(query.limit ?? 10, viewer?.id) };
  }

  @Public()
  @Get('trending/posts')
  trendingPosts(@Query() query: ListPostsQuery, @OptionalUser() viewer?: AuthenticatedUser) {
    return this.feed.trendingPosts(query.limit ?? 20, viewer?.id);
  }
}

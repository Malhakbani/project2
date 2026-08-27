import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, OptionalUser, Public } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/decorators';
import {
  AssignModeratorDto, CreateTopicDto, ListTopicsQuery, UpdateTopicDto,
} from './dto/topics.dto';
import { ModeratorsService } from './moderators.service';
import { TopicsService } from './topics.service';

@ApiTags('topics')
@Controller('topics')
export class TopicsController {
  constructor(
    private readonly topics: TopicsService,
    private readonly moderators: ModeratorsService,
  ) {}

  @Public()
  @Get()
  list(@Query() query: ListTopicsQuery, @OptionalUser() viewer?: AuthenticatedUser) {
    return this.topics.list(query, viewer?.id);
  }

  @Public()
  @Get('tree')
  async tree(@OptionalUser() viewer?: AuthenticatedUser) {
    return { items: await this.topics.tree(viewer?.id) };
  }

  @Public()
  @Get('suggested')
  async suggested(@Query() query: ListTopicsQuery, @OptionalUser() viewer?: AuthenticatedUser) {
    return { items: await this.topics.suggestions(viewer?.id, query.limit ?? 10) };
  }

  @Get('followed')
  async followed(@CurrentUser() user: AuthenticatedUser) {
    return { items: await this.topics.followedTopics(user.id) };
  }

  @Public()
  @Get(':slug')
  async bySlug(@Param('slug') slug: string, @OptionalUser() viewer?: AuthenticatedUser) {
    const topic = await this.topics.getBySlug(slug);
    return this.topics.view(topic, viewer?.id, true);
  }

  @Post()
  async create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateTopicDto) {
    const topic = await this.topics.create(user, dto);
    return this.topics.view(topic, user.id);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateTopicDto,
  ) {
    const topic = await this.topics.update(user, id, dto);
    return this.topics.view(topic, user.id);
  }

  @Post(':id/follow')
  follow(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.topics.follow(user.id, id);
  }

  @Delete(':id/follow')
  unfollow(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.topics.unfollow(user.id, id);
  }

  @Public()
  @Get(':id/moderators')
  async listModerators(@Param('id') id: string) {
    const rows = await this.moderators.listForTopic(id);
    return {
      items: rows.map((r) => ({
        userId: r.userId,
        username: r.user?.username,
        permissions: r.permissions,
        since: r.createdAt,
      })),
    };
  }

  @Post(':id/moderators')
  async assignModerator(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AssignModeratorDto,
  ) {
    const assignment = await this.moderators.assign({
      actor, topicId: id, userId: dto.userId, permissions: dto.permissions,
    });
    return { userId: assignment.userId, permissions: assignment.permissions };
  }

  @Delete(':id/moderators/:userId')
  async revokeModerator(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Param('userId') userId: string,
  ) {
    await this.moderators.revoke(actor, id, userId);
    return { ok: true };
  }

  /** What the signed-in user is allowed to do in this topic — drives the iOS UI. */
  @Get(':id/moderation-context')
  async moderationContext(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { permissions: await this.moderators.permissionsFor(user.id, id) };
  }
}

import {
  Body, Controller, Delete, Get, Param, Patch, Post as HttpPost, Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, OptionalUser, Public } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/decorators';
import { TargetType } from '../../common/enums';
import { CommentsService } from './comments.service';
import {
  CreateCommentDto, CreatePostDto, ListPostsQuery, UpdateCommentDto, UpdatePostDto, VoteDto,
} from './dto/content.dto';
import { PostsService } from './posts.service';
import { VotesService } from './votes.service';

@ApiTags('posts')
@Controller('posts')
export class PostsController {
  constructor(
    private readonly posts: PostsService,
    private readonly comments: CommentsService,
    private readonly votes: VotesService,
  ) {}

  @HttpPost()
  async create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePostDto) {
    const post = await this.posts.create(user, dto);
    return this.posts.getById(post.id, user.id);
  }

  @Public()
  @Get(':id')
  get(@Param('id') id: string, @OptionalUser() viewer?: AuthenticatedUser) {
    return this.posts.getById(id, viewer?.id);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdatePostDto,
  ) {
    await this.posts.update(user, id, dto);
    return this.posts.getById(id, user.id);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    await this.posts.remove(user, id);
    return { ok: true };
  }

  @HttpPost(':id/vote')
  vote(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: VoteDto) {
    return this.votes.vote(user.id, TargetType.POST, id, dto.value);
  }

  @Public()
  @Get(':id/comments')
  async thread(@Param('id') id: string, @OptionalUser() viewer?: AuthenticatedUser) {
    return { items: await this.comments.thread(id, viewer?.id) };
  }

  @HttpPost(':id/comments')
  async comment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateCommentDto,
  ) {
    const comment = await this.comments.create(user, id, dto);
    return {
      id: comment.id,
      postId: comment.postId,
      parentCommentId: comment.parentCommentId,
      content: comment.content,
      depth: comment.depth,
      createdAt: comment.createdAt,
      author: { id: user.id, username: user.username },
      score: 0,
      replyCount: 0,
      viewerVote: 0,
      replies: [],
    };
  }
}

@ApiTags('comments')
@Controller('comments')
export class CommentsController {
  constructor(
    private readonly comments: CommentsService,
    private readonly votes: VotesService,
  ) {}

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateCommentDto,
  ) {
    const comment = await this.comments.update(user, id, dto);
    return { id: comment.id, content: comment.content, editedAt: comment.editedAt };
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    await this.comments.remove(user, id);
    return { ok: true };
  }

  @HttpPost(':id/vote')
  vote(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: VoteDto) {
    return this.votes.vote(user.id, TargetType.COMMENT, id, dto.value);
  }
}

@ApiTags('topics')
@Controller('topics/:topicId/posts')
export class TopicPostsController {
  constructor(private readonly posts: PostsService) {}

  @Public()
  @Get()
  list(
    @Param('topicId') topicId: string,
    @Query() query: ListPostsQuery,
    @OptionalUser() viewer?: AuthenticatedUser,
  ) {
    return this.posts.listByTopic(topicId, query, viewer?.id);
  }
}

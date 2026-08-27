import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, OptionalUser, Public } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/decorators';
import { PaginationQuery } from '../../common/pagination';
import { ChangeUsernameDto, UpdateSettingsDto } from './dto/users.dto';
import { UsernameService } from './username.service';
import { UsersService } from './users.service';

@ApiTags('users')
@Controller()
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly usernames: UsernameService,
  ) {}

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.users.toPrivateProfile(user.id);
  }

  @Patch('me')
  async updateMe(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateSettingsDto) {
    await this.users.updateSettings(user.id, dto);
    return this.users.toPrivateProfile(user.id);
  }

  @Get('me/username')
  async usernameQuote(@CurrentUser() user: AuthenticatedUser) {
    return this.users.quoteUsernameChange(await this.users.getById(user.id));
  }

  @Patch('me/username')
  async changeUsername(@CurrentUser() user: AuthenticatedUser, @Body() dto: ChangeUsernameDto) {
    const updated = await this.users.changeUsername(user.id, dto.username);
    return { username: updated.username, nextChange: await this.users.quoteUsernameChange(updated) };
  }

  @Public()
  @Get('usernames/:username/available')
  async available(@Param('username') username: string) {
    return { available: !(await this.usernames.isTaken(username)) };
  }

  @Public()
  @Get('users/:username')
  async profile(@Param('username') username: string, @OptionalUser() viewer?: AuthenticatedUser) {
    const user = await this.users.getByUsername(username);
    return this.users.toPublicProfile(user, viewer?.id);
  }

  @Public()
  @Get('users/:username/posts')
  async posts(
    @Param('username') username: string,
    @Query() query: PaginationQuery,
    @OptionalUser() viewer?: AuthenticatedUser,
  ) {
    const user = await this.users.getByUsername(username);
    return this.users.history(user.id, viewer, 'posts', query.limit!, query.offset!);
  }

  @Public()
  @Get('users/:username/comments')
  async comments(
    @Param('username') username: string,
    @Query() query: PaginationQuery,
    @OptionalUser() viewer?: AuthenticatedUser,
  ) {
    const user = await this.users.getByUsername(username);
    return this.users.history(user.id, viewer, 'comments', query.limit!, query.offset!);
  }

  @Post('users/:username/follow')
  async follow(@CurrentUser() viewer: AuthenticatedUser, @Param('username') username: string) {
    const target = await this.users.getByUsername(username);
    return this.users.follow(viewer.id, target.id);
  }

  @Delete('users/:username/follow')
  async unfollow(@CurrentUser() viewer: AuthenticatedUser, @Param('username') username: string) {
    const target = await this.users.getByUsername(username);
    return this.users.unfollow(viewer.id, target.id);
  }

  @Public()
  @Get('users/:username/followers')
  async followers(@Param('username') username: string, @Query() query: PaginationQuery) {
    const user = await this.users.getByUsername(username);
    return this.users.followers(user.id, query.limit!, query.offset!);
  }

  @Public()
  @Get('users/:username/following')
  async following(@Param('username') username: string, @Query() query: PaginationQuery) {
    const user = await this.users.getByUsername(username);
    return this.users.following(user.id, query.limit!, query.offset!);
  }
}

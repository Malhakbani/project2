import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Comment, Post, Topic, User, Vote } from '../../database/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { TopicsModule } from '../topics/topics.module';
import { UsersModule } from '../users/users.module';
import { CommentsService } from './comments.service';
import {
  CommentsController, PostsController, TopicPostsController,
} from './content.controller';
import { PostsService } from './posts.service';
import { VotesService } from './votes.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Post, Comment, Vote, Topic, User]),
    TopicsModule,
    UsersModule,
    NotificationsModule,
  ],
  controllers: [PostsController, CommentsController, TopicPostsController],
  providers: [PostsService, CommentsService, VotesService],
  exports: [PostsService, CommentsService, VotesService],
})
export class ContentModule {}

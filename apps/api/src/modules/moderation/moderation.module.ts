import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Appeal, Comment, ModerationAction, Post, Report, User,
} from '../../database/entities';
import { ContentModule } from '../content/content.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TopicsModule } from '../topics/topics.module';
import { AppealsService } from './appeals.service';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Report, ModerationAction, Appeal, Post, Comment, User]),
    TopicsModule,
    ContentModule,
    NotificationsModule,
  ],
  controllers: [ModerationController],
  providers: [ModerationService, AppealsService],
  exports: [ModerationService, AppealsService],
})
export class ModerationModule {}

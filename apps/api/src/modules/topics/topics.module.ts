import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ModeratorAssignment, Topic, TopicFollow } from '../../database/entities';
import { ModeratorsService } from './moderators.service';
import { TopicsController } from './topics.controller';
import { TopicsService } from './topics.service';

@Module({
  imports: [TypeOrmModule.forFeature([Topic, TopicFollow, ModeratorAssignment])],
  controllers: [TopicsController],
  providers: [TopicsService, ModeratorsService],
  exports: [TopicsService, ModeratorsService],
})
export class TopicsModule {}

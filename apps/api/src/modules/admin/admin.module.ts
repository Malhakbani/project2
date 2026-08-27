import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AdminAssignment, Appeal, Badge, Comment, Post, Report, User, UserBadge,
} from '../../database/entities';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { ModerationModule } from '../moderation/moderation.module';
import { TopicsModule } from '../topics/topics.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Post, Comment, Report, Appeal, AdminAssignment, Badge, UserBadge]),
    ModerationModule,
    TopicsModule,
    EntitlementsModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}

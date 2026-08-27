import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Badge, Comment, Post, User, UserBadge, UserFollow,
} from '../../database/entities';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { UsernameService } from './username.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserFollow, UserBadge, Badge, Post, Comment]),
    EntitlementsModule,
  ],
  controllers: [UsersController],
  providers: [UsersService, UsernameService],
  exports: [UsersService, UsernameService],
})
export class UsersModule {}

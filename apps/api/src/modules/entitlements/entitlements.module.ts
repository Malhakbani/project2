import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Entitlement } from '../../database/entities';
import { EntitlementsController } from './entitlements.controller';
import { EntitlementsService } from './entitlements.service';
import { StoreKitService } from './storekit.service';

@Module({
  imports: [TypeOrmModule.forFeature([Entitlement])],
  controllers: [EntitlementsController],
  providers: [EntitlementsService, StoreKitService],
  exports: [EntitlementsService],
})
export class EntitlementsModule {}

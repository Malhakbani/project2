import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/decorators';
import { RegisterPurchaseDto } from './dto/purchase.dto';
import { EntitlementsService } from './entitlements.service';
import { StoreKitService } from './storekit.service';

@ApiTags('entitlements')
@Controller('purchases')
export class EntitlementsController {
  constructor(
    private readonly entitlements: EntitlementsService,
    private readonly storeKit: StoreKitService,
  ) {}

  /** Called by the iOS client after StoreKit reports a finished transaction. */
  @Post()
  async register(@CurrentUser() user: AuthenticatedUser, @Body() dto: RegisterPurchaseDto) {
    const verified = await this.storeKit.verify(dto);
    const entitlement = await this.entitlements.grantFromPurchase({
      userId: user.id,
      productId: verified.productId,
      transactionId: verified.transactionId,
      type: verified.entitlementType,
      metadata: { environment: verified.environment },
    });
    return { id: entitlement.id, type: entitlement.type, status: entitlement.status };
  }

  @Get()
  async mine(@CurrentUser() user: AuthenticatedUser) {
    const items = await this.entitlements.listForUser(user.id);
    return {
      items: items.map((e) => ({
        id: e.id, type: e.type, status: e.status, source: e.source,
        productId: e.productId, createdAt: e.createdAt, consumedAt: e.consumedAt,
      })),
    };
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { EntitlementType } from '../../common/enums';
import { RegisterPurchaseDto } from './dto/purchase.dto';
import { USERNAME_CHANGE_PRODUCT_ID } from './entitlements.service';

export interface VerifiedPurchase {
  productId: string;
  transactionId: string;
  entitlementType: EntitlementType;
  environment: 'sandbox' | 'production' | 'unverified';
}

const PRODUCT_ENTITLEMENTS: Record<string, EntitlementType> = {
  [USERNAME_CHANGE_PRODUCT_ID]: EntitlementType.USERNAME_CHANGE,
};

/**
 * Boundary for Apple's App Store Server API. v1 ships the pass-through
 * implementation used in development; production swaps in JWS verification of
 * the signed transaction against Apple's root certificates. Keeping it behind
 * an interface means the username-change flow never learns about receipts.
 */
@Injectable()
export class StoreKitService {
  private readonly logger = new Logger(StoreKitService.name);

  async verify(dto: RegisterPurchaseDto): Promise<VerifiedPurchase> {
    if (!dto.signedTransaction) {
      this.logger.warn(`Unsigned purchase accepted for ${dto.productId} (dev mode)`);
    }
    return {
      productId: dto.productId,
      transactionId: dto.transactionId,
      entitlementType: PRODUCT_ENTITLEMENTS[dto.productId] ?? EntitlementType.PREMIUM,
      environment: dto.signedTransaction ? 'production' : 'unverified',
    };
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import {
  EntitlementSource, EntitlementStatus, EntitlementType,
} from '../../common/enums';
import { Entitlement } from '../../database/entities';

export const USERNAME_CHANGE_PRODUCT_ID = 'sa.almajlis.app.username_change';

/**
 * Purchases and premium state live apart from the user schema (spec §8), so a
 * future premium tier or paid badge is a new row here, not a migration.
 *
 * v1 only issues USERNAME_CHANGE credits, bought through StoreKit — Saudi has
 * no external-payment carve-out, so IAP is the only route (spec §7).
 */
@Injectable()
export class EntitlementsService {
  private readonly logger = new Logger(EntitlementsService.name);

  constructor(
    @InjectRepository(Entitlement) private readonly entitlements: Repository<Entitlement>,
  ) {}

  /**
   * Records a verified StoreKit transaction. `transactionId` is unique, so a
   * replayed receipt returns the original entitlement instead of a second credit.
   */
  async grantFromPurchase(input: {
    userId: string;
    productId: string;
    transactionId: string;
    type?: EntitlementType;
    metadata?: Record<string, unknown>;
  }): Promise<Entitlement> {
    const existing = await this.entitlements.findOne({
      where: { transactionId: input.transactionId },
    });
    if (existing) {
      if (existing.userId !== input.userId) {
        throw ApiError.conflict('entitlement.duplicate_transaction');
      }
      return existing;
    }

    const entitlement = this.entitlements.create({
      userId: input.userId,
      type: input.type ?? EntitlementType.USERNAME_CHANGE,
      status: EntitlementStatus.ACTIVE,
      source: EntitlementSource.IAP,
      productId: input.productId,
      transactionId: input.transactionId,
      metadata: input.metadata ?? null,
    });
    return this.entitlements.save(entitlement);
  }

  /** Staff/promo grant from the admin panel — same table, different source. */
  async grant(userId: string, type: EntitlementType, metadata?: Record<string, unknown>) {
    return this.entitlements.save(
      this.entitlements.create({
        userId,
        type,
        status: EntitlementStatus.ACTIVE,
        source: EntitlementSource.GRANT,
        metadata: metadata ?? null,
      }),
    );
  }

  async findActive(userId: string, type: EntitlementType): Promise<Entitlement | null> {
    return this.entitlements.findOne({
      where: { userId, type, status: EntitlementStatus.ACTIVE, consumedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
  }

  /** Burns one credit. Returns false when the user has none. */
  async consume(userId: string, type: EntitlementType): Promise<boolean> {
    const entitlement = await this.findActive(userId, type);
    if (!entitlement) return false;
    entitlement.status = EntitlementStatus.CONSUMED;
    entitlement.consumedAt = new Date();
    await this.entitlements.save(entitlement);
    this.logger.log(`Consumed ${type} entitlement ${entitlement.id} for user ${userId}`);
    return true;
  }

  async listForUser(userId: string): Promise<Entitlement[]> {
    return this.entitlements.find({ where: { userId }, order: { createdAt: 'DESC' } });
  }
}

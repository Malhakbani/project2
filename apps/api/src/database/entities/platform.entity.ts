import {
  Column, CreateDateColumn, Entity, Index, PrimaryColumn,
  PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';
import {
  AdminRole, BadgeKind, EntitlementSource, EntitlementStatus,
  EntitlementType, NotificationType, TargetType,
} from '../../common/enums';
import { JSON_TYPE, TIMESTAMP_TYPE } from '../column-types';

/** RBAC for the internal admin platform — a user may hold several roles. */
@Entity('admin_assignments')
@Index('uq_admin_user_role', ['userId', 'role'], { unique: true })
export class AdminAssignment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @Column({ type: 'varchar', length: 32 })
  role: AdminRole;

  @Column({ type: 'uuid', nullable: true })
  grantedById: string | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

/**
 * Badges are an open-ended concept from day one (spec §8): a future paid
 * "gold tag" is a new row here, not a schema change. `kind` keeps cosmetic
 * badges visually separable from trust badges in every client.
 */
@Entity('badges')
export class Badge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('uq_badges_key', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  key: string;

  @Column({ type: 'varchar', length: 80 })
  nameAr: string;

  @Column({ type: 'varchar', length: 80 })
  nameEn: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  descriptionAr: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  descriptionEn: string | null;

  @Column({ type: 'varchar', length: 16 })
  kind: BadgeKind;

  /** Client-side asset key; no CDN dependency in the schema. */
  @Column({ type: 'varchar', length: 120, nullable: true })
  iconRef: string | null;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

@Entity('user_badges')
export class UserBadge {
  @PrimaryColumn('uuid')
  userId: string;

  @PrimaryColumn('uuid')
  badgeId: string;

  @Column({ type: 'uuid', nullable: true })
  grantedById: string | null;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  expiresAt: Date | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

/**
 * Purchases and premium status live here, decoupled from the user schema
 * (spec §8). v1 only issues USERNAME_CHANGE entitlements via StoreKit.
 */
@Entity('entitlements')
@Index('ix_entitlements_user_type', ['userId', 'type', 'status'])
export class Entitlement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @Column({ type: 'varchar', length: 32 })
  type: EntitlementType;

  @Column({ type: 'varchar', length: 16, default: EntitlementStatus.ACTIVE })
  status: EntitlementStatus;

  @Column({ type: 'varchar', length: 16 })
  source: EntitlementSource;

  @Column({ type: 'varchar', length: 120, nullable: true })
  productId: string | null;

  /** Apple's original_transaction_id — unique so a receipt can't be replayed. */
  @Index('uq_entitlements_transaction', { unique: true })
  @Column({ type: 'varchar', length: 120, nullable: true })
  transactionId: string | null;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  expiresAt: Date | null;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  consumedAt: Date | null;

  @Column({ type: JSON_TYPE, nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;

  @UpdateDateColumn({ type: TIMESTAMP_TYPE })
  updatedAt: Date;
}

@Entity('device_tokens')
@Index('uq_device_token', ['token'], { unique: true })
export class DeviceToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @Column({ type: 'varchar', length: 255 })
  token: string;

  @Column({ type: 'varchar', length: 16, default: 'ios' })
  platform: string;

  @Column({ type: 'varchar', length: 8, default: 'ar' })
  locale: string;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  lastSeenAt: Date | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

/** In-app inbox row; the APNs payload is derived from it at send time. */
@Entity('notifications')
@Index('ix_notifications_user', ['userId', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @Column({ type: 'varchar', length: 32 })
  type: NotificationType;

  @Column({ type: 'uuid', nullable: true })
  actorId: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  targetType: TargetType | null;

  @Column({ type: 'uuid', nullable: true })
  targetId: string | null;

  /** Localisation payload: clients render from keys + params, not server prose. */
  @Column({ type: JSON_TYPE, nullable: true })
  data: Record<string, unknown> | null;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  readAt: Date | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

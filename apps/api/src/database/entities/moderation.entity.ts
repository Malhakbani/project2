import {
  Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn,
} from 'typeorm';
import {
  ActorScope, AppealStatus, ModerationActionType, ReportReason,
  ReportStatus, TargetType,
} from '../../common/enums';
import { TEXT_TYPE, TIMESTAMP_TYPE } from '../column-types';

@Entity('reports')
@Index('ix_reports_status_topic', ['status', 'topicId'])
@Index('ix_reports_target', ['targetType', 'targetId'])
export class Report {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  reporterId: string;

  @Column({ type: 'varchar', length: 16 })
  targetType: TargetType;

  @Column('uuid')
  targetId: string;

  /** Denormalised so a report lands in the right topic's moderation queue. */
  @Column({ type: 'uuid', nullable: true })
  topicId: string | null;

  /** The author of the reported content — the escalation ladder acts on them. */
  @Column({ type: 'uuid', nullable: true })
  targetUserId: string | null;

  @Column({ type: 'varchar', length: 32 })
  reason: ReportReason;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  details: string | null;

  @Column({ type: 'varchar', length: 16, default: ReportStatus.PENDING })
  status: ReportStatus;

  @Column({ type: 'uuid', nullable: true })
  resolvedById: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  resolutionNote: string | null;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  resolvedAt: Date | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

/** Immutable audit log of every moderator/admin action. */
@Entity('moderation_actions')
@Index('ix_mod_actions_target_user', ['targetUserId'])
@Index('ix_mod_actions_topic', ['topicId'])
export class ModerationAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  actorId: string;

  @Column({ type: 'varchar', length: 16, default: ActorScope.MODERATOR })
  actorScope: ActorScope;

  @Column({ type: 'varchar', length: 32 })
  action: ModerationActionType;

  @Column({ type: 'varchar', length: 16 })
  targetType: TargetType;

  @Column('uuid')
  targetId: string;

  @Column({ type: 'uuid', nullable: true })
  targetUserId: string | null;

  @Column({ type: 'uuid', nullable: true })
  topicId: string | null;

  @Column({ type: 'uuid', nullable: true })
  reportId: string | null;

  @Column({ type: TEXT_TYPE, nullable: true })
  reason: string | null;

  /** Suspension length; null for warnings, removals and permanent bans. */
  @Column({ type: 'int', nullable: true })
  durationDays: number | null;

  @Column({ default: false })
  reversed: boolean;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

/**
 * Appeals must be reviewed by someone other than the acting moderator
 * (spec §4.6); escalated appeals are decided by a platform admin.
 */
@Entity('appeals')
@Index('ix_appeals_status', ['status'])
export class Appeal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  actionId: string;

  @Column('uuid')
  userId: string;

  @Column({ type: TEXT_TYPE })
  message: string;

  @Column({ type: 'varchar', length: 16, default: AppealStatus.OPEN })
  status: AppealStatus;

  @Column({ type: 'uuid', nullable: true })
  reviewerId: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  decisionNote: string | null;

  @Column({ default: false })
  escalated: boolean;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  decidedAt: Date | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

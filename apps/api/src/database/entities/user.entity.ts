import {
  Column, CreateDateColumn, DeleteDateColumn, Entity, Index,
  PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';
import { Language, UserStatus } from '../../common/enums';
import { TIMESTAMP_TYPE } from '../column-types';

/**
 * Pseudonymous account. `email` is private and must never leave the API in a
 * public response (spec §5) — see UsersService.toPublicProfile().
 */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 32 })
  username: string;

  /** Lower-cased uniqueness key: usernames are case-insensitively unique. */
  @Index('uq_users_username_lower', { unique: true })
  @Column({ type: 'varchar', length: 32 })
  usernameLower: string;

  @Index('uq_users_email', { unique: true })
  @Column({ type: 'varchar', length: 320, select: false })
  email: string;

  @Column({ type: 'varchar', length: 8, default: Language.AR })
  languagePref: Language;

  @Column({ type: 'varchar', length: 16, default: UserStatus.ACTIVE })
  status: UserStatus;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  suspendedUntil: Date | null;

  @Column({ type: 'int', default: 0 })
  usernameChangeCount: number;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  usernameChangedAt: Date | null;

  @Column({ type: 'int', default: 0 })
  postKarma: number;

  @Column({ type: 'int', default: 0 })
  commentKarma: number;

  @Column({ type: 'varchar', length: 300, nullable: true })
  bio: string | null;

  @Column({ default: true })
  pushEnabled: boolean;

  @Column({ default: true })
  pushRepliesEnabled: boolean;

  @Column({ default: true })
  pushMentionsEnabled: boolean;

  @Column({ default: true })
  pushTrendingEnabled: boolean;

  @Column({ default: true })
  pushModActionsEnabled: boolean;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  lastActiveAt: Date | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;

  @UpdateDateColumn({ type: TIMESTAMP_TYPE })
  updatedAt: Date;

  @DeleteDateColumn({ type: TIMESTAMP_TYPE })
  deletedAt: Date | null;
}

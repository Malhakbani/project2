import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { TIMESTAMP_TYPE } from '../column-types';

export enum OtpPurpose {
  SIGNUP = 'signup',
  LOGIN = 'login',
  EMAIL_CHANGE = 'email_change',
}

/** One-time codes are stored hashed; the plaintext only ever exists in the email. */
@Entity('otp_codes')
@Index('ix_otp_email_purpose', ['emailLower', 'purpose'])
export class OtpCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 320 })
  emailLower: string;

  @Column({ type: 'varchar', length: 32 })
  purpose: OtpPurpose;

  @Column({ type: 'varchar', length: 128 })
  codeHash: string;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: TIMESTAMP_TYPE })
  expiresAt: Date;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  consumedAt: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  requestIp: string | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

/** Refresh tokens are opaque + hashed at rest so a DB leak can't mint sessions. */
@Entity('sessions')
@Index('ix_sessions_user', ['userId'])
export class Session {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @Index('uq_sessions_token', { unique: true })
  @Column({ type: 'varchar', length: 128 })
  refreshTokenHash: string;

  @Column({ type: 'varchar', length: 128, nullable: true })
  deviceId: string | null;

  @Column({ type: 'varchar', length: 256, nullable: true })
  userAgent: string | null;

  @Column({ type: TIMESTAMP_TYPE })
  expiresAt: Date;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

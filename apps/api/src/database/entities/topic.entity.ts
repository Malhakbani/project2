import {
  Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne,
  PrimaryColumn, PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';
import { ModeratorPermission, TopicStatus } from '../../common/enums';
import { JSON_TYPE, TIMESTAMP_TYPE } from '../column-types';
import { User } from './user.entity';

/** Main topics nest subtopics one level deep (spec §4.3). */
@Entity('topics')
export class Topic {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('uq_topics_slug', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  slug: string;

  @Index('ix_topics_parent')
  @Column({ type: 'uuid', nullable: true })
  parentTopicId: string | null;

  @ManyToOne(() => Topic, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parentTopicId' })
  parentTopic: Topic | null;

  @Column({ type: 'varchar', length: 80 })
  nameAr: string;

  @Column({ type: 'varchar', length: 80 })
  nameEn: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  descriptionAr: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  descriptionEn: string | null;

  @Column({ type: 'varchar', length: 16, default: TopicStatus.ACTIVE })
  status: TopicStatus;

  @Column({ type: 'int', default: 0 })
  followerCount: number;

  @Column({ type: 'int', default: 0 })
  postCount: number;

  /** Interest tags used by "suggested topics" on the home explorer. */
  @Column({ type: JSON_TYPE, nullable: true })
  interests: string[] | null;

  @Column({ type: 'uuid', nullable: true })
  createdById: string | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;

  @UpdateDateColumn({ type: TIMESTAMP_TYPE })
  updatedAt: Date;
}

@Entity('topic_follows')
export class TopicFollow {
  @PrimaryColumn('uuid')
  userId: string;

  @PrimaryColumn('uuid')
  topicId: string;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

@Entity('user_follows')
export class UserFollow {
  @PrimaryColumn('uuid')
  followerId: string;

  @PrimaryColumn('uuid')
  followedId: string;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

/** Moderators are scoped to a topic; a subtopic inherits its parent's mods. */
@Entity('moderator_assignments')
@Index('uq_moderator_user_topic', ['userId', 'topicId'], { unique: true })
export class ModeratorAssignment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column('uuid')
  topicId: string;

  @ManyToOne(() => Topic, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'topicId' })
  topic: Topic;

  @Column({ type: JSON_TYPE })
  permissions: ModeratorPermission[];

  @Column({ type: 'uuid', nullable: true })
  assignedById: string | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;
}

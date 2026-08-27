import {
  Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne,
  PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';
import { CommentType, ContentStatus, PostType, TargetType } from '../../common/enums';
import { FLOAT_TYPE, TEXT_TYPE, TIMESTAMP_TYPE } from '../column-types';
import { Topic } from './topic.entity';
import { User } from './user.entity';

@Entity('posts')
@Index('ix_posts_topic_hot', ['topicId', 'status', 'hotScore'])
@Index('ix_posts_author', ['authorId'])
@Index('ix_posts_created', ['createdAt'])
export class Post {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  topicId: string;

  @ManyToOne(() => Topic, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'topicId' })
  topic: Topic;

  @Column('uuid')
  authorId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'authorId' })
  author: User;

  @Column({ type: 'varchar', length: 16, default: PostType.TEXT })
  type: PostType;

  @Column({ type: 'varchar', length: 300 })
  title: string;

  /** Body text for text posts; caption for link/image posts. */
  @Column({ type: TEXT_TYPE, nullable: true })
  content: string | null;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  url: string | null;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  imageUrl: string | null;

  @Column({ type: 'varchar', length: 16, default: ContentStatus.PUBLISHED })
  status: ContentStatus;

  @Column({ default: false })
  pinned: boolean;

  @Column({ default: false })
  locked: boolean;

  @Column({ type: 'int', default: 0 })
  score: number;

  @Column({ type: 'int', default: 0 })
  upvotes: number;

  @Column({ type: 'int', default: 0 })
  downvotes: number;

  @Column({ type: 'int', default: 0 })
  commentCount: number;

  /** Reddit-style time-decayed rank, recomputed on every vote. */
  @Column({ type: FLOAT_TYPE, default: 0 })
  hotScore: number;

  @Column({ type: 'varchar', length: 300, nullable: true })
  removalReason: string | null;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  editedAt: Date | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;

  @UpdateDateColumn({ type: TIMESTAMP_TYPE })
  updatedAt: Date;
}

@Entity('comments')
@Index('ix_comments_post', ['postId', 'status'])
@Index('ix_comments_parent', ['parentCommentId'])
@Index('ix_comments_author', ['authorId'])
export class Comment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  postId: string;

  @ManyToOne(() => Post, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'postId' })
  post: Post;

  @Column({ type: 'uuid', nullable: true })
  parentCommentId: string | null;

  @ManyToOne(() => Comment, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parentCommentId' })
  parentComment: Comment | null;

  @Column('uuid')
  authorId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'authorId' })
  author: User;

  @Column({ type: 'varchar', length: 16, default: CommentType.TEXT })
  type: CommentType;

  @Column({ type: TEXT_TYPE })
  content: string;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  url: string | null;

  @Column({ type: 'varchar', length: 2048, nullable: true })
  imageUrl: string | null;

  @Column({ type: 'varchar', length: 16, default: ContentStatus.PUBLISHED })
  status: ContentStatus;

  /** Nesting depth, capped by CommentsService to keep threads renderable. */
  @Column({ type: 'int', default: 0 })
  depth: number;

  @Column({ type: 'int', default: 0 })
  score: number;

  @Column({ type: 'int', default: 0 })
  upvotes: number;

  @Column({ type: 'int', default: 0 })
  downvotes: number;

  @Column({ type: 'int', default: 0 })
  replyCount: number;

  @Column({ type: 'varchar', length: 300, nullable: true })
  removalReason: string | null;

  @Column({ type: TIMESTAMP_TYPE, nullable: true })
  editedAt: Date | null;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;

  @UpdateDateColumn({ type: TIMESTAMP_TYPE })
  updatedAt: Date;
}

/** One row per (user, target); value flips between +1 and -1, deleted on unvote. */
@Entity('votes')
@Index('uq_votes_user_target', ['userId', 'targetType', 'targetId'], { unique: true })
export class Vote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @Column({ type: 'varchar', length: 16 })
  targetType: TargetType;

  @Column('uuid')
  targetId: string;

  @Column({ type: 'int' })
  value: number;

  @CreateDateColumn({ type: TIMESTAMP_TYPE })
  createdAt: Date;

  @UpdateDateColumn({ type: TIMESTAMP_TYPE })
  updatedAt: Date;
}

import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1787866801636 implements MigrationInterface {
    name = 'InitialSchema1787866801636'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "username" character varying(32) NOT NULL, "usernameLower" character varying(32) NOT NULL, "email" character varying(320) NOT NULL, "languagePref" character varying(8) NOT NULL DEFAULT 'ar', "status" character varying(16) NOT NULL DEFAULT 'active', "suspendedUntil" TIMESTAMP WITH TIME ZONE, "usernameChangeCount" integer NOT NULL DEFAULT '0', "usernameChangedAt" TIMESTAMP WITH TIME ZONE, "postKarma" integer NOT NULL DEFAULT '0', "commentKarma" integer NOT NULL DEFAULT '0', "bio" character varying(300), "pushEnabled" boolean NOT NULL DEFAULT true, "pushRepliesEnabled" boolean NOT NULL DEFAULT true, "pushMentionsEnabled" boolean NOT NULL DEFAULT true, "pushTrendingEnabled" boolean NOT NULL DEFAULT true, "pushModActionsEnabled" boolean NOT NULL DEFAULT true, "lastActiveAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_users_username_lower" ON "users" ("usernameLower") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_users_email" ON "users" ("email") `);
        await queryRunner.query(`CREATE TABLE "otp_codes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "emailLower" character varying(320) NOT NULL, "purpose" character varying(32) NOT NULL, "codeHash" character varying(128) NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "consumedAt" TIMESTAMP WITH TIME ZONE, "requestIp" character varying(64), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_9d0487965ac1837d57fec4d6a26" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_otp_email_purpose" ON "otp_codes" ("emailLower", "purpose") `);
        await queryRunner.query(`CREATE TABLE "sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "refreshTokenHash" character varying(128) NOT NULL, "deviceId" character varying(128), "userAgent" character varying(256), "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "revokedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3238ef96f18b355b671619111bc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_sessions_token" ON "sessions" ("refreshTokenHash") `);
        await queryRunner.query(`CREATE INDEX "ix_sessions_user" ON "sessions" ("userId") `);
        await queryRunner.query(`CREATE TABLE "topics" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "slug" character varying(64) NOT NULL, "parentTopicId" uuid, "nameAr" character varying(80) NOT NULL, "nameEn" character varying(80) NOT NULL, "descriptionAr" character varying(500), "descriptionEn" character varying(500), "status" character varying(16) NOT NULL DEFAULT 'active', "followerCount" integer NOT NULL DEFAULT '0', "postCount" integer NOT NULL DEFAULT '0', "interests" jsonb, "createdById" uuid, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_e4aa99a3fa60ec3a37d1fc4e853" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_topics_slug" ON "topics" ("slug") `);
        await queryRunner.query(`CREATE INDEX "ix_topics_parent" ON "topics" ("parentTopicId") `);
        await queryRunner.query(`CREATE TABLE "topic_follows" ("userId" uuid NOT NULL, "topicId" uuid NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_826866690f0a4572fa494d90b9c" PRIMARY KEY ("userId", "topicId"))`);
        await queryRunner.query(`CREATE TABLE "user_follows" ("followerId" uuid NOT NULL, "followedId" uuid NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c67b13661547ebf19852abb9493" PRIMARY KEY ("followerId", "followedId"))`);
        await queryRunner.query(`CREATE TABLE "moderator_assignments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "topicId" uuid NOT NULL, "permissions" jsonb NOT NULL, "assignedById" uuid, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_49a914ac6a3d4b54835ba7bba65" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_moderator_user_topic" ON "moderator_assignments" ("userId", "topicId") `);
        await queryRunner.query(`CREATE TABLE "posts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "topicId" uuid NOT NULL, "authorId" uuid NOT NULL, "type" character varying(16) NOT NULL DEFAULT 'text', "title" character varying(300) NOT NULL, "content" text, "url" character varying(2048), "imageUrl" character varying(2048), "status" character varying(16) NOT NULL DEFAULT 'published', "pinned" boolean NOT NULL DEFAULT false, "locked" boolean NOT NULL DEFAULT false, "score" integer NOT NULL DEFAULT '0', "upvotes" integer NOT NULL DEFAULT '0', "downvotes" integer NOT NULL DEFAULT '0', "commentCount" integer NOT NULL DEFAULT '0', "hotScore" double precision NOT NULL DEFAULT '0', "removalReason" character varying(300), "editedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_2829ac61eff60fcec60d7274b9e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_posts_created" ON "posts" ("createdAt") `);
        await queryRunner.query(`CREATE INDEX "ix_posts_author" ON "posts" ("authorId") `);
        await queryRunner.query(`CREATE INDEX "ix_posts_topic_hot" ON "posts" ("topicId", "status", "hotScore") `);
        await queryRunner.query(`CREATE TABLE "comments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "postId" uuid NOT NULL, "parentCommentId" uuid, "authorId" uuid NOT NULL, "type" character varying(16) NOT NULL DEFAULT 'text', "content" text NOT NULL, "url" character varying(2048), "imageUrl" character varying(2048), "status" character varying(16) NOT NULL DEFAULT 'published', "depth" integer NOT NULL DEFAULT '0', "score" integer NOT NULL DEFAULT '0', "upvotes" integer NOT NULL DEFAULT '0', "downvotes" integer NOT NULL DEFAULT '0', "replyCount" integer NOT NULL DEFAULT '0', "removalReason" character varying(300), "editedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_8bf68bc960f2b69e818bdb90dcb" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_comments_author" ON "comments" ("authorId") `);
        await queryRunner.query(`CREATE INDEX "ix_comments_parent" ON "comments" ("parentCommentId") `);
        await queryRunner.query(`CREATE INDEX "ix_comments_post" ON "comments" ("postId", "status") `);
        await queryRunner.query(`CREATE TABLE "votes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "targetType" character varying(16) NOT NULL, "targetId" uuid NOT NULL, "value" integer NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_f3d9fd4a0af865152c3f59db8ff" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_votes_user_target" ON "votes" ("userId", "targetType", "targetId") `);
        await queryRunner.query(`CREATE TABLE "reports" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "reporterId" uuid NOT NULL, "targetType" character varying(16) NOT NULL, "targetId" uuid NOT NULL, "topicId" uuid, "targetUserId" uuid, "reason" character varying(32) NOT NULL, "details" character varying(1000), "status" character varying(16) NOT NULL DEFAULT 'pending', "resolvedById" uuid, "resolutionNote" character varying(500), "resolvedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d9013193989303580053c0b5ef6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_reports_target" ON "reports" ("targetType", "targetId") `);
        await queryRunner.query(`CREATE INDEX "ix_reports_status_topic" ON "reports" ("status", "topicId") `);
        await queryRunner.query(`CREATE TABLE "moderation_actions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "actorId" uuid NOT NULL, "actorScope" character varying(16) NOT NULL DEFAULT 'moderator', "action" character varying(32) NOT NULL, "targetType" character varying(16) NOT NULL, "targetId" uuid NOT NULL, "targetUserId" uuid, "topicId" uuid, "reportId" uuid, "reason" text, "durationDays" integer, "reversed" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d259906fb4d2a5ef718f1f66e35" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_mod_actions_topic" ON "moderation_actions" ("topicId") `);
        await queryRunner.query(`CREATE INDEX "ix_mod_actions_target_user" ON "moderation_actions" ("targetUserId") `);
        await queryRunner.query(`CREATE TABLE "appeals" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "actionId" uuid NOT NULL, "userId" uuid NOT NULL, "message" text NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'open', "reviewerId" uuid, "decisionNote" character varying(1000), "escalated" boolean NOT NULL DEFAULT false, "decidedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ebd2050a02aa78081b5346152bc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_appeals_status" ON "appeals" ("status") `);
        await queryRunner.query(`CREATE TABLE "admin_assignments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "role" character varying(32) NOT NULL, "grantedById" uuid, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_aa2abc048389c8fed05d5cd1bff" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_admin_user_role" ON "admin_assignments" ("userId", "role") `);
        await queryRunner.query(`CREATE TABLE "badges" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "key" character varying(64) NOT NULL, "nameAr" character varying(80) NOT NULL, "nameEn" character varying(80) NOT NULL, "descriptionAr" character varying(300), "descriptionEn" character varying(300), "kind" character varying(16) NOT NULL, "iconRef" character varying(120), "active" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_8a651318b8de577e8e217676466" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_badges_key" ON "badges" ("key") `);
        await queryRunner.query(`CREATE TABLE "user_badges" ("userId" uuid NOT NULL, "badgeId" uuid NOT NULL, "grantedById" uuid, "expiresAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_76e9ac35f4d56715c688a345fe6" PRIMARY KEY ("userId", "badgeId"))`);
        await queryRunner.query(`CREATE TABLE "entitlements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "type" character varying(32) NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'active', "source" character varying(16) NOT NULL, "productId" character varying(120), "transactionId" character varying(120), "expiresAt" TIMESTAMP WITH TIME ZONE, "consumedAt" TIMESTAMP WITH TIME ZONE, "metadata" jsonb, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6a45cb6f5747d49365a879bffde" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_entitlements_transaction" ON "entitlements" ("transactionId") `);
        await queryRunner.query(`CREATE INDEX "ix_entitlements_user_type" ON "entitlements" ("userId", "type", "status") `);
        await queryRunner.query(`CREATE TABLE "device_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "token" character varying(255) NOT NULL, "platform" character varying(16) NOT NULL DEFAULT 'ios', "locale" character varying(8) NOT NULL DEFAULT 'ar', "lastSeenAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_84700be257607cfb1f9dc2e52c3" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_device_token" ON "device_tokens" ("token") `);
        await queryRunner.query(`CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "type" character varying(32) NOT NULL, "actorId" uuid, "targetType" character varying(16), "targetId" uuid, "data" jsonb, "readAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_notifications_user" ON "notifications" ("userId", "createdAt") `);
        await queryRunner.query(`ALTER TABLE "topics" ADD CONSTRAINT "FK_20a21fa14bbef099ec3cf4632c7" FOREIGN KEY ("parentTopicId") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "moderator_assignments" ADD CONSTRAINT "FK_545c2981cd77854ea6fbc97f1f3" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "moderator_assignments" ADD CONSTRAINT "FK_a485ad9c228468b6104c8d2ff70" FOREIGN KEY ("topicId") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "posts" ADD CONSTRAINT "FK_7053388f60ec8ee652b912bcc7e" FOREIGN KEY ("topicId") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "posts" ADD CONSTRAINT "FK_c5a322ad12a7bf95460c958e80e" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "comments" ADD CONSTRAINT "FK_e44ddaaa6d058cb4092f83ad61f" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "comments" ADD CONSTRAINT "FK_4875672591221a61ace66f2d4f9" FOREIGN KEY ("parentCommentId") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "comments" ADD CONSTRAINT "FK_4548cc4a409b8651ec75f70e280" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "comments" DROP CONSTRAINT "FK_4548cc4a409b8651ec75f70e280"`);
        await queryRunner.query(`ALTER TABLE "comments" DROP CONSTRAINT "FK_4875672591221a61ace66f2d4f9"`);
        await queryRunner.query(`ALTER TABLE "comments" DROP CONSTRAINT "FK_e44ddaaa6d058cb4092f83ad61f"`);
        await queryRunner.query(`ALTER TABLE "posts" DROP CONSTRAINT "FK_c5a322ad12a7bf95460c958e80e"`);
        await queryRunner.query(`ALTER TABLE "posts" DROP CONSTRAINT "FK_7053388f60ec8ee652b912bcc7e"`);
        await queryRunner.query(`ALTER TABLE "moderator_assignments" DROP CONSTRAINT "FK_a485ad9c228468b6104c8d2ff70"`);
        await queryRunner.query(`ALTER TABLE "moderator_assignments" DROP CONSTRAINT "FK_545c2981cd77854ea6fbc97f1f3"`);
        await queryRunner.query(`ALTER TABLE "topics" DROP CONSTRAINT "FK_20a21fa14bbef099ec3cf4632c7"`);
        await queryRunner.query(`DROP INDEX "public"."ix_notifications_user"`);
        await queryRunner.query(`DROP TABLE "notifications"`);
        await queryRunner.query(`DROP INDEX "public"."uq_device_token"`);
        await queryRunner.query(`DROP TABLE "device_tokens"`);
        await queryRunner.query(`DROP INDEX "public"."ix_entitlements_user_type"`);
        await queryRunner.query(`DROP INDEX "public"."uq_entitlements_transaction"`);
        await queryRunner.query(`DROP TABLE "entitlements"`);
        await queryRunner.query(`DROP TABLE "user_badges"`);
        await queryRunner.query(`DROP INDEX "public"."uq_badges_key"`);
        await queryRunner.query(`DROP TABLE "badges"`);
        await queryRunner.query(`DROP INDEX "public"."uq_admin_user_role"`);
        await queryRunner.query(`DROP TABLE "admin_assignments"`);
        await queryRunner.query(`DROP INDEX "public"."ix_appeals_status"`);
        await queryRunner.query(`DROP TABLE "appeals"`);
        await queryRunner.query(`DROP INDEX "public"."ix_mod_actions_target_user"`);
        await queryRunner.query(`DROP INDEX "public"."ix_mod_actions_topic"`);
        await queryRunner.query(`DROP TABLE "moderation_actions"`);
        await queryRunner.query(`DROP INDEX "public"."ix_reports_status_topic"`);
        await queryRunner.query(`DROP INDEX "public"."ix_reports_target"`);
        await queryRunner.query(`DROP TABLE "reports"`);
        await queryRunner.query(`DROP INDEX "public"."uq_votes_user_target"`);
        await queryRunner.query(`DROP TABLE "votes"`);
        await queryRunner.query(`DROP INDEX "public"."ix_comments_post"`);
        await queryRunner.query(`DROP INDEX "public"."ix_comments_parent"`);
        await queryRunner.query(`DROP INDEX "public"."ix_comments_author"`);
        await queryRunner.query(`DROP TABLE "comments"`);
        await queryRunner.query(`DROP INDEX "public"."ix_posts_topic_hot"`);
        await queryRunner.query(`DROP INDEX "public"."ix_posts_author"`);
        await queryRunner.query(`DROP INDEX "public"."ix_posts_created"`);
        await queryRunner.query(`DROP TABLE "posts"`);
        await queryRunner.query(`DROP INDEX "public"."uq_moderator_user_topic"`);
        await queryRunner.query(`DROP TABLE "moderator_assignments"`);
        await queryRunner.query(`DROP TABLE "user_follows"`);
        await queryRunner.query(`DROP TABLE "topic_follows"`);
        await queryRunner.query(`DROP INDEX "public"."ix_topics_parent"`);
        await queryRunner.query(`DROP INDEX "public"."uq_topics_slug"`);
        await queryRunner.query(`DROP TABLE "topics"`);
        await queryRunner.query(`DROP INDEX "public"."ix_sessions_user"`);
        await queryRunner.query(`DROP INDEX "public"."uq_sessions_token"`);
        await queryRunner.query(`DROP TABLE "sessions"`);
        await queryRunner.query(`DROP INDEX "public"."ix_otp_email_purpose"`);
        await queryRunner.query(`DROP TABLE "otp_codes"`);
        await queryRunner.query(`DROP INDEX "public"."uq_users_email"`);
        await queryRunner.query(`DROP INDEX "public"."uq_users_username_lower"`);
        await queryRunner.query(`DROP TABLE "users"`);
    }

}

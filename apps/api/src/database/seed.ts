import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import {
  AdminRole, BadgeKind, Language, ModeratorPermission, PostType,
} from '../common/enums';
import { hotScore } from '../common/ranking';
import {
  AdminAssignment, Badge, Comment, ModeratorAssignment, Post, Topic,
  TopicFollow, User,
} from './entities';

/**
 * Seeds the launch taxonomy, trust badges and the first super admin.
 * Idempotent: re-running only fills in what's missing.
 *
 *   npm run seed                       # taxonomy + badges + admin
 *   SEED_DEMO=true npm run seed        # plus demo accounts and discussion
 */

const TOPICS: Array<{
  slug: string; nameAr: string; nameEn: string; descriptionAr: string;
  descriptionEn: string; interests: string[];
  subtopics: Array<{ slug: string; nameAr: string; nameEn: string }>;
}> = [
  {
    slug: 'technology', nameAr: 'تقنية', nameEn: 'Technology',
    descriptionAr: 'نقاشات التقنية والبرمجة والذكاء الاصطناعي',
    descriptionEn: 'Technology, software and AI discussions',
    interests: ['tech', 'software', 'ai'],
    subtopics: [
      { slug: 'programming', nameAr: 'برمجة', nameEn: 'Programming' },
      { slug: 'ai', nameAr: 'ذكاء اصطناعي', nameEn: 'Artificial Intelligence' },
      { slug: 'startups', nameAr: 'شركات ناشئة', nameEn: 'Startups' },
    ],
  },
  {
    slug: 'saudi', nameAr: 'شؤون محلية', nameEn: 'Saudi Affairs',
    descriptionAr: 'الشأن المحلي والمبادرات والخدمات',
    descriptionEn: 'Local news, initiatives and public services',
    interests: ['local', 'news'],
    subtopics: [
      { slug: 'riyadh', nameAr: 'الرياض', nameEn: 'Riyadh' },
      { slug: 'jeddah', nameAr: 'جدة', nameEn: 'Jeddah' },
      { slug: 'dammam', nameAr: 'الدمام', nameEn: 'Dammam' },
    ],
  },
  {
    slug: 'sports', nameAr: 'رياضة', nameEn: 'Sports',
    descriptionAr: 'الدوري والمنتخب وكل ما يخص الرياضة',
    descriptionEn: 'Leagues, the national team and everything sport',
    interests: ['sports'],
    subtopics: [
      { slug: 'football', nameAr: 'كرة قدم', nameEn: 'Football' },
      { slug: 'esports', nameAr: 'رياضات إلكترونية', nameEn: 'Esports' },
    ],
  },
  {
    slug: 'culture', nameAr: 'ثقافة وأدب', nameEn: 'Culture & Literature',
    descriptionAr: 'الكتب والشعر والفنون',
    descriptionEn: 'Books, poetry and the arts',
    interests: ['culture', 'books'],
    subtopics: [
      { slug: 'books', nameAr: 'كتب', nameEn: 'Books' },
      { slug: 'poetry', nameAr: 'شعر', nameEn: 'Poetry' },
    ],
  },
  {
    slug: 'finance', nameAr: 'اقتصاد', nameEn: 'Finance',
    descriptionAr: 'الأسواق والاستثمار وإدارة المال',
    descriptionEn: 'Markets, investing and personal finance',
    interests: ['finance', 'investing'],
    subtopics: [
      { slug: 'markets', nameAr: 'أسواق', nameEn: 'Markets' },
      { slug: 'personal-finance', nameAr: 'مال شخصي', nameEn: 'Personal Finance' },
    ],
  },
  {
    slug: 'ask', nameAr: 'اسأل المجلس', nameEn: 'Ask Al Majlis',
    descriptionAr: 'اطرح سؤالك على المجلس',
    descriptionEn: 'Put your question to the community',
    interests: ['questions'],
    subtopics: [{ slug: 'advice', nameAr: 'نصائح', nameEn: 'Advice' }],
  },
];

/** Only trust badges exist in v1; cosmetic badges are a future concern (spec §8). */
const BADGES = [
  {
    key: 'moderator', nameAr: 'مشرف', nameEn: 'Moderator', kind: BadgeKind.TRUST,
    descriptionAr: 'مشرف على أحد المواضيع', descriptionEn: 'Moderates a topic',
    iconRef: 'badge.moderator',
  },
  {
    key: 'verified', nameAr: 'موثّق', nameEn: 'Verified', kind: BadgeKind.TRUST,
    descriptionAr: 'حساب موثّق من إدارة المنصة', descriptionEn: 'Verified by the platform team',
    iconRef: 'badge.verified',
  },
  {
    key: 'founding_member', nameAr: 'عضو مؤسس', nameEn: 'Founding Member',
    kind: BadgeKind.ACHIEVEMENT,
    descriptionAr: 'من أوائل المنضمين إلى المجلس',
    descriptionEn: 'Among the first members of Al Majlis',
    iconRef: 'badge.founding',
  },
];

async function seed() {
  const logger = new Logger('Seed');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  const ds = app.get(DataSource);

  const topics = ds.getRepository(Topic);
  const badges = ds.getRepository(Badge);
  const users = ds.getRepository(User);
  const admins = ds.getRepository(AdminAssignment);

  for (const definition of TOPICS) {
    let parent = await topics.findOne({ where: { slug: definition.slug } });
    if (!parent) {
      parent = await topics.save(topics.create({
        slug: definition.slug,
        nameAr: definition.nameAr,
        nameEn: definition.nameEn,
        descriptionAr: definition.descriptionAr,
        descriptionEn: definition.descriptionEn,
        interests: definition.interests,
      }));
      logger.log(`Topic ${definition.slug}`);
    }
    for (const child of definition.subtopics) {
      const existing = await topics.findOne({ where: { slug: child.slug } });
      if (existing) continue;
      await topics.save(topics.create({
        slug: child.slug,
        nameAr: child.nameAr,
        nameEn: child.nameEn,
        parentTopicId: parent.id,
        interests: definition.interests,
      }));
      logger.log(`  Subtopic ${child.slug}`);
    }
  }

  for (const badge of BADGES) {
    if (await badges.findOne({ where: { key: badge.key } })) continue;
    await badges.save(badges.create(badge));
    logger.log(`Badge ${badge.key}`);
  }

  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@almajlis.sa').toLowerCase();
  let admin = await users.findOne({ where: { email: adminEmail } });
  if (!admin) {
    admin = await users.save(users.create({
      email: adminEmail,
      username: 'majlis_admin',
      usernameLower: 'majlis_admin',
      languagePref: Language.AR,
    }));
    logger.log(`Super admin ${adminEmail} (sign in with an OTP to that address)`);
  }
  if (!(await admins.findOne({ where: { userId: admin.id, role: AdminRole.SUPER_ADMIN } }))) {
    await admins.save(admins.create({ userId: admin.id, role: AdminRole.SUPER_ADMIN }));
  }

  if (process.env.SEED_DEMO === 'true') await seedDemo(ds, logger);

  await app.close();
  logger.log('Seed complete');
}

async function seedDemo(ds: DataSource, logger: Logger) {
  const users = ds.getRepository(User);
  const topics = ds.getRepository(Topic);
  const posts = ds.getRepository(Post);
  const comments = ds.getRepository(Comment);
  const follows = ds.getRepository(TopicFollow);
  const moderators = ds.getRepository(ModeratorAssignment);

  const demoUsers = [
    { username: 'quiet_falcon_204', email: 'falcon@demo.almajlis.sa' },
    { username: 'noble_oryx_871', email: 'oryx@demo.almajlis.sa' },
    { username: 'bright_dune_337', email: 'dune@demo.almajlis.sa' },
  ];
  const created: User[] = [];
  for (const demo of demoUsers) {
    const existing = await users.findOne({ where: { email: demo.email } });
    created.push(existing ?? await users.save(users.create({
      ...demo, usernameLower: demo.username, languagePref: Language.AR,
    })));
  }

  const tech = await topics.findOneOrFail({ where: { slug: 'technology' } });
  const local = await topics.findOneOrFail({ where: { slug: 'saudi' } });

  if (!(await moderators.findOne({ where: { userId: created[0].id, topicId: tech.id } }))) {
    await moderators.save(moderators.create({
      userId: created[0].id,
      topicId: tech.id,
      permissions: Object.values(ModeratorPermission),
    }));
  }

  const samples = [
    {
      topic: tech, author: created[0],
      title: 'ما أفضل مزود سحابي لاستضافة البيانات داخل المملكة؟',
      content: 'أبحث عن تجارب فعلية مع مراكز البيانات المحلية من ناحية الأداء والامتثال.',
    },
    {
      topic: tech, author: created[1],
      title: 'تجربتي في بناء تطبيق iOS بواجهة عربية بالكامل',
      content: 'أهم درس: صمّم للاتجاه من اليمين إلى اليسار من البداية، لا تعالجه لاحقًا.',
    },
    {
      topic: local, author: created[2],
      title: 'أفضل الأماكن الهادئة للعمل عن بُعد في الرياض',
      content: 'أبحث عن مقاهي بإنترنت جيد ومقاعد مريحة.',
    },
  ];

  for (const sample of samples) {
    if (await posts.findOne({ where: { title: sample.title } })) continue;
    const post = await posts.save(posts.create({
      topicId: sample.topic.id,
      authorId: sample.author.id,
      type: PostType.TEXT,
      title: sample.title,
      content: sample.content,
      score: Math.floor(Math.random() * 40),
    }));
    post.hotScore = hotScore(post.score, post.createdAt);
    await posts.save(post);
    await comments.save(comments.create({
      postId: post.id,
      authorId: created[(created.indexOf(sample.author) + 1) % created.length].id,
      content: 'سؤال جيد — لدي تجربة مشابهة وسأشاركها بالتفصيل.',
    }));
    await posts.increment({ id: post.id }, 'commentCount', 1);
    await topics.increment({ id: sample.topic.id }, 'postCount', 1);
    logger.log(`Demo post: ${sample.title}`);
  }

  for (const user of created) {
    for (const topic of [tech, local]) {
      if (await follows.findOne({ where: { userId: user.id, topicId: topic.id } })) continue;
      await follows.save(follows.create({ userId: user.id, topicId: topic.id }));
      await topics.increment({ id: topic.id }, 'followerCount', 1);
    }
  }
}

void seed().catch((err) => {
  new Logger('Seed').error(err);
  process.exit(1);
});

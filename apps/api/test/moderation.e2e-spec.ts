import {
  AdminRole, AppealStatus, ModerationActionType, ModeratorPermission,
  PostType, ReportReason, TargetType, UserStatus,
} from '../src/common/enums';
import { auth, createTestContext, TestContext, TestUser } from './utils';

describe('Trust & safety: reports, moderation ladder, appeals (spec §4.6)', () => {
  let ctx: TestContext;
  let admin: TestUser;
  let modA: TestUser;
  let modB: TestUser;
  let author: TestUser;
  let reporter: TestUser;
  let topicId: string;

  const createPost = async (user: TestUser, title = 'محتوى مخالف') => {
    const res = await ctx.http()
      .post('/posts')
      .set(auth(user))
      .send({ topicId, type: PostType.TEXT, title, content: 'نص المنشور' })
      .expect(201);
    return res.body.id as string;
  };

  beforeAll(async () => {
    ctx = await createTestContext();
    admin = await ctx.signIn('t-admin@almajlis.sa');
    await ctx.makeAdmin(admin.id, AdminRole.SUPER_ADMIN);
    admin = await ctx.signIn('t-admin@almajlis.sa');

    modA = await ctx.signIn('mod-a@example.sa');
    modB = await ctx.signIn('mod-b@example.sa');
    author = await ctx.signIn('t-author@example.sa');
    reporter = await ctx.signIn('t-reporter@example.sa');

    const topic = await ctx.http()
      .post('/topics')
      .set(auth(admin))
      .send({ slug: 'majlis', nameAr: 'مجلس', nameEn: 'Majlis' })
      .expect(201);
    topicId = topic.body.id;

    await ctx.makeModerator(topicId, modA.id);
    await ctx.makeModerator(topicId, modB.id);
  });

  afterAll(async () => { await ctx.close(); });

  it('rejects reporting your own content', async () => {
    const postId = await createPost(author);
    const res = await ctx.http()
      .post('/reports')
      .set(auth(author))
      .send({ targetType: TargetType.POST, targetId: postId, reason: ReportReason.SPAM })
      .expect(400);
    expect(res.body.error.code).toBe('moderation.self_report');
  });

  it('rejects a duplicate report from the same user', async () => {
    const postId = await createPost(author);
    const payload = { targetType: TargetType.POST, targetId: postId, reason: ReportReason.SPAM };
    await ctx.http().post('/reports').set(auth(reporter)).send(payload).expect(201);
    const res = await ctx.http().post('/reports').set(auth(reporter)).send(payload).expect(409);
    expect(res.body.error.code).toBe('moderation.duplicate_report');
  });

  it('routes a report into the moderation queue of its topic only', async () => {
    const postId = await createPost(author, 'بلاغ للطابور');
    await ctx.http()
      .post('/reports')
      .set(auth(reporter))
      .send({ targetType: TargetType.POST, targetId: postId, reason: ReportReason.HARASSMENT })
      .expect(201);

    const queue = await ctx.http().get('/moderation/queue').set(auth(modA)).expect(200);
    expect(queue.body.items.some((r: any) => r.targetId === postId)).toBe(true);
    expect(queue.body.items[0].preview.kind).toBe('post');

    // A user who moderates nothing gets no queue at all.
    const outsider = await ctx.http().get('/moderation/queue').set(auth(reporter)).expect(403);
    expect(outsider.body.error.code).toBe('moderation.forbidden');
  });

  it('removes reported content, hides it from others and notifies the author', async () => {
    const postId = await createPost(author, 'سيُحذف');
    const report = await ctx.http()
      .post('/reports')
      .set(auth(reporter))
      .send({ targetType: TargetType.POST, targetId: postId, reason: ReportReason.HATE_SPEECH })
      .expect(201);

    await ctx.http()
      .post('/moderation/actions')
      .set(auth(modA))
      .send({
        action: ModerationActionType.REMOVE_CONTENT,
        targetType: TargetType.POST,
        targetId: postId,
        reportId: report.body.id,
        reason: 'مخالف لسياسة المحتوى',
      })
      .expect(201);

    const asStranger = await ctx.http().get(`/posts/${postId}`).expect(200);
    expect(asStranger.body.status).toBe('removed');
    expect(asStranger.body.title).toBe('');

    const asAuthor = await ctx.http().get(`/posts/${postId}`).set(auth(author)).expect(200);
    expect(asAuthor.body.title).toBe('سيُحذف');
    expect(asAuthor.body.removalReason).toBe('مخالف لسياسة المحتوى');

    const notifications = await ctx.http().get('/notifications').set(auth(author)).expect(200);
    expect(notifications.body.items.some((n: any) => n.type === 'mod_action')).toBe(true);

    const queue = await ctx.http().get('/moderation/queue').set(auth(modA)).expect(200);
    expect(queue.body.items.some((r: any) => r.id === report.body.id)).toBe(false);
  });

  it('blocks moderation by someone who does not moderate the topic', async () => {
    const postId = await createPost(author);
    const res = await ctx.http()
      .post('/moderation/actions')
      .set(auth(reporter))
      .send({
        action: ModerationActionType.REMOVE_CONTENT,
        targetType: TargetType.POST,
        targetId: postId,
      })
      .expect(403);
    expect(res.body.error.code).toBe('moderation.forbidden');
  });

  it('walks the escalation ladder: warn, then suspend, then ban', async () => {
    const offender = await ctx.signIn('offender@example.sa');
    const postId = await createPost(offender);

    const first = await ctx.http()
      .get(`/moderation/users/${offender.id}/history`)
      .set(auth(modA))
      .expect(200);
    expect(first.body.next).toBe(ModerationActionType.WARN);

    await ctx.http()
      .post('/moderation/actions')
      .set(auth(modA))
      .send({
        action: ModerationActionType.WARN,
        targetType: TargetType.POST,
        targetId: postId,
        reason: 'تحذير أول',
      })
      .expect(201);

    const second = await ctx.http()
      .get(`/moderation/users/${offender.id}/history`)
      .set(auth(modA))
      .expect(200);
    expect(second.body.next).toBe(ModerationActionType.SUSPEND_USER);
    expect(second.body.priorSanctions).toBe(1);

    await ctx.http()
      .post('/moderation/actions')
      .set(auth(modA))
      .send({
        action: ModerationActionType.SUSPEND_USER,
        targetType: TargetType.POST,
        targetId: postId,
        durationDays: 3,
        reason: 'تكرار المخالفة',
      })
      .expect(201);

    const third = await ctx.http()
      .get(`/moderation/users/${offender.id}/history`)
      .set(auth(modA))
      .expect(200);
    expect(third.body.next).toBe(ModerationActionType.BAN_USER);

    // A suspended user can still read and appeal, but cannot post.
    const write = await ctx.http()
      .post('/posts')
      .set(auth(offender))
      .send({ topicId, type: PostType.TEXT, title: 'أثناء الإيقاف', content: 'محتوى' })
      .expect(403);
    expect(write.body.error.code).toBe('auth.account_suspended');
    await ctx.http().get('/me').set(auth(offender)).expect(200);
  });

  it('requires a different reviewer for an appeal and reinstates on overturn', async () => {
    const postId = await createPost(author, 'اعتراض');
    const action = await ctx.http()
      .post('/moderation/actions')
      .set(auth(modA))
      .send({
        action: ModerationActionType.REMOVE_CONTENT,
        targetType: TargetType.POST,
        targetId: postId,
        reason: 'إزالة',
      })
      .expect(201);

    const appeal = await ctx.http()
      .post('/appeals')
      .set(auth(author))
      .send({ actionId: action.body.id, message: 'المحتوى لا يخالف السياسة' })
      .expect(201);

    await ctx.http()
      .post('/appeals')
      .set(auth(author))
      .send({ actionId: action.body.id, message: 'مرة أخرى' })
      .expect(409);

    // The moderator who acted may not review their own decision.
    const sameReviewer = await ctx.http()
      .post(`/appeals/${appeal.body.id}/decide`)
      .set(auth(modA))
      .send({ status: AppealStatus.UPHELD })
      .expect(403);
    expect(sameReviewer.body.error.code).toBe('appeal.same_reviewer');

    // …and it doesn't show up in their appeal queue either.
    const modAQueue = await ctx.http().get('/appeals/queue').set(auth(modA)).expect(200);
    expect(modAQueue.body.items.some((a: any) => a.id === appeal.body.id)).toBe(false);

    const modBQueue = await ctx.http().get('/appeals/queue').set(auth(modB)).expect(200);
    expect(modBQueue.body.items.some((a: any) => a.id === appeal.body.id)).toBe(true);

    await ctx.http()
      .post(`/appeals/${appeal.body.id}/decide`)
      .set(auth(modB))
      .send({ status: AppealStatus.OVERTURNED, note: 'أعيد النشر' })
      .expect(201);

    const restored = await ctx.http().get(`/posts/${postId}`).expect(200);
    expect(restored.body.status).toBe('published');
    expect(restored.body.title).toBe('اعتراض');
  });

  it('escalates an appeal to a platform admin who has the final say', async () => {
    const postId = await createPost(author, 'تصعيد');
    const action = await ctx.http()
      .post('/moderation/actions')
      .set(auth(modA))
      .send({
        action: ModerationActionType.REMOVE_CONTENT,
        targetType: TargetType.POST,
        targetId: postId,
      })
      .expect(201);

    const appeal = await ctx.http()
      .post('/appeals')
      .set(auth(author))
      .send({ actionId: action.body.id, message: 'أرجو المراجعة' })
      .expect(201);

    await ctx.http()
      .post(`/appeals/${appeal.body.id}/decide`)
      .set(auth(modB))
      .send({ status: AppealStatus.OPEN, escalate: true, note: 'يحتاج قرار إداري' })
      .expect(201);

    // Escalated appeals leave the moderator queue entirely.
    const modQueue = await ctx.http().get('/appeals/queue').set(auth(modB)).expect(200);
    expect(modQueue.body.items.some((a: any) => a.id === appeal.body.id)).toBe(false);

    const adminQueue = await ctx.http().get('/admin/appeals').set(auth(admin)).expect(200);
    expect(adminQueue.body.items.some((a: any) => a.id === appeal.body.id)).toBe(true);

    const decided = await ctx.http()
      .post(`/appeals/${appeal.body.id}/decide`)
      .set(auth(admin))
      .send({ status: AppealStatus.UPHELD, note: 'القرار نهائي' })
      .expect(201);
    expect(decided.body.status).toBe(AppealStatus.UPHELD);
  });

  it('honours scoped moderator permissions', async () => {
    const limited = await ctx.signIn('limited-mod@example.sa');
    await ctx.makeModerator(topicId, limited.id, [ModeratorPermission.PIN_POSTS]);
    const postId = await createPost(author);

    await ctx.http()
      .post('/moderation/actions')
      .set(auth(limited))
      .send({ action: ModerationActionType.PIN_POST, targetType: TargetType.POST, targetId: postId })
      .expect(201);

    const res = await ctx.http()
      .post('/moderation/actions')
      .set(auth(limited))
      .send({
        action: ModerationActionType.REMOVE_CONTENT,
        targetType: TargetType.POST,
        targetId: postId,
      })
      .expect(403);
    expect(res.body.error.code).toBe('moderation.forbidden');

    const listing = await ctx.http().get(`/topics/${topicId}/posts`).expect(200);
    expect(listing.body.items[0].id).toBe(postId);
    expect(listing.body.items[0].pinned).toBe(true);
  });

  it('bans a user through the admin platform and locks them out', async () => {
    const target = await ctx.signIn('to-ban@example.sa');
    await ctx.http()
      .patch(`/admin/users/${target.id}/status`)
      .set(auth(admin))
      .send({ status: UserStatus.BANNED, reason: 'انتهاك جسيم' })
      .expect(200);

    const res = await ctx.http().get('/me').set(auth(target)).expect(403);
    expect(res.body.error.code).toBe('auth.account_banned');
  });
});

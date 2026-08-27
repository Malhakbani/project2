import { AdminRole, BadgeKind, PostType, TargetType } from '../src/common/enums';
import { auth, createTestContext, TestContext, TestUser } from './utils';

describe('Admin platform RBAC (spec §4.7)', () => {
  let ctx: TestContext;
  let superAdmin: TestUser;
  let contentAdmin: TestUser;
  let analyst: TestUser;
  let member: TestUser;
  let topicId: string;
  let postId: string;

  const signInAs = async (email: string, role: AdminRole) => {
    const user = await ctx.signIn(email);
    await ctx.makeAdmin(user.id, role);
    return ctx.signIn(email); // token carries the role after the grant
  };

  beforeAll(async () => {
    ctx = await createTestContext();
    superAdmin = await signInAs('super@almajlis.sa', AdminRole.SUPER_ADMIN);
    contentAdmin = await signInAs('content@almajlis.sa', AdminRole.CONTENT_ADMIN);
    analyst = await signInAs('analyst@almajlis.sa', AdminRole.ANALYST);
    member = await ctx.signIn('member@example.sa');

    const topic = await ctx.http()
      .post('/admin/topics')
      .set(auth(superAdmin))
      .send({ slug: 'news', nameAr: 'أخبار', nameEn: 'News' })
      .expect(201);
    topicId = topic.body.id;

    const post = await ctx.http()
      .post('/posts')
      .set(auth(member))
      .send({ topicId, type: PostType.TEXT, title: 'خبر', content: 'تفاصيل' })
      .expect(201);
    postId = post.body.id;
  });

  afterAll(async () => { await ctx.close(); });

  it('keeps ordinary members out of the admin platform', async () => {
    const res = await ctx.http().get('/admin/metrics').set(auth(member)).expect(403);
    expect(res.body.error.code).toBe('admin.forbidden');
  });

  it('reports platform metrics to roles that hold metrics access', async () => {
    const res = await ctx.http().get('/admin/metrics').set(auth(analyst)).expect(200);
    expect(res.body.users.total).toBeGreaterThan(0);
    expect(res.body.content.posts).toBeGreaterThan(0);
    expect(res.body.trustAndSafety).toHaveProperty('pendingReports');
  });

  it('scopes each role to its own permissions', async () => {
    // An analyst may read content but not manage users or staff.
    await ctx.http().get('/admin/posts').set(auth(analyst)).expect(200);
    await ctx.http().get('/admin/users').set(auth(analyst)).expect(403);
    await ctx.http().get('/admin/staff').set(auth(analyst)).expect(403);

    // A content admin manages content and topics, not staff roles.
    await ctx.http().get('/admin/posts').set(auth(contentAdmin)).expect(200);
    await ctx.http().get('/admin/staff').set(auth(contentAdmin)).expect(403);
    await ctx.http()
      .post('/admin/content/remove')
      .set(auth(contentAdmin))
      .send({ targetType: TargetType.POST, targetId: postId, reason: 'مخالفة' })
      .expect(201);

    const removed = await ctx.http().get(`/posts/${postId}`).expect(200);
    expect(removed.body.status).toBe('removed');

    await ctx.http()
      .post('/admin/content/restore')
      .set(auth(contentAdmin))
      .send({ targetType: TargetType.POST, targetId: postId })
      .expect(201);
    const restored = await ctx.http().get(`/posts/${postId}`).expect(200);
    expect(restored.body.status).toBe('published');
  });

  it('exposes a user record with email to user admins only', async () => {
    const res = await ctx.http()
      .get(`/admin/users/${member.id}`)
      .set(auth(superAdmin))
      .expect(200);
    expect(res.body.email).toBe('member@example.sa');
    expect(res.body.counts.posts).toBeGreaterThan(0);

    await ctx.http().get(`/admin/users/${member.id}`).set(auth(analyst)).expect(403);
  });

  it('grants and revokes staff roles, and refuses to remove the last super admin', async () => {
    const staff = await ctx.signIn('new-staff@almajlis.sa');

    await ctx.http()
      .post('/admin/staff')
      .set(auth(superAdmin))
      .send({ userId: staff.id, role: AdminRole.SUPPORT })
      .expect(201);

    const list = await ctx.http().get('/admin/staff').set(auth(superAdmin)).expect(200);
    expect(list.body.items.some((s: any) => s.userId === staff.id)).toBe(true);
    expect(list.body.roles.length).toBeGreaterThan(0);

    const support = await ctx.signIn('new-staff@almajlis.sa');
    await ctx.http().get('/admin/users').set(auth(support)).expect(200);
    await ctx.http().get('/admin/staff').set(auth(support)).expect(403);

    await ctx.http()
      .delete(`/admin/staff/${staff.id}/${AdminRole.SUPPORT}`)
      .set(auth(superAdmin))
      .expect(200);

    const res = await ctx.http()
      .delete(`/admin/staff/${superAdmin.id}/${AdminRole.SUPER_ADMIN}`)
      .set(auth(superAdmin))
      .expect(403);
    expect(res.body.error.details.reason).toBe('last_super_admin');
  });

  it('creates badges as an open-ended concept and grants them to users', async () => {
    const badge = await ctx.http()
      .post('/admin/badges')
      .set(auth(superAdmin))
      .send({
        key: 'verified', nameAr: 'موثّق', nameEn: 'Verified',
        kind: BadgeKind.TRUST, iconRef: 'badge.verified',
      })
      .expect(201);

    await ctx.http()
      .post(`/admin/users/${member.id}/badges`)
      .set(auth(superAdmin))
      .send({ badgeId: badge.body.id })
      .expect(201);

    const profile = await ctx.http().get(`/users/${member.username}`).expect(200);
    expect(profile.body.badges).toEqual([
      expect.objectContaining({ key: 'verified', kind: BadgeKind.TRUST }),
    ]);
  });
});

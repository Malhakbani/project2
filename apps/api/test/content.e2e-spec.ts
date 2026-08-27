import { AdminRole, FeedSort, PostType } from '../src/common/enums';
import { auth, createTestContext, TestContext, TestUser } from './utils';

describe('Topics, posts, comments, votes and feeds (spec §4.2–4.3)', () => {
  let ctx: TestContext;
  let admin: TestUser;
  let author: TestUser;
  let reader: TestUser;
  let topicId: string;
  let subtopicId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    admin = await ctx.signIn('admin@almajlis.sa');
    await ctx.makeAdmin(admin.id, AdminRole.SUPER_ADMIN);
    admin = await ctx.signIn('admin@almajlis.sa'); // re-issue token with admin roles
    author = await ctx.signIn('author@example.sa');
    reader = await ctx.signIn('reader@example.sa');

    const topic = await ctx.http()
      .post('/topics')
      .set(auth(admin))
      .send({
        slug: 'technology', nameAr: 'تقنية', nameEn: 'Technology',
        descriptionAr: 'نقاشات تقنية', descriptionEn: 'Tech discussions',
        interests: ['tech'],
      })
      .expect(201);
    topicId = topic.body.id;

    const subtopic = await ctx.http()
      .post('/topics')
      .set(auth(admin))
      .send({ slug: 'ai', nameAr: 'ذكاء اصطناعي', nameEn: 'AI', parentTopicId: topicId })
      .expect(201);
    subtopicId = subtopic.body.id;
  });

  afterAll(async () => { await ctx.close(); });

  it('only platform staff can create main topics', async () => {
    const res = await ctx.http()
      .post('/topics')
      .set(auth(author))
      .send({ slug: 'sports', nameAr: 'رياضة', nameEn: 'Sports' })
      .expect(403);
    expect(res.body.error.code).toBe('admin.forbidden');
  });

  it('refuses to nest a subtopic under a subtopic', async () => {
    const res = await ctx.http()
      .post('/topics')
      .set(auth(admin))
      .send({ slug: 'llm', nameAr: 'نماذج', nameEn: 'LLMs', parentTopicId: subtopicId })
      .expect(400);
    expect(res.body.error.code).toBe('topic.nesting_too_deep');
  });

  it('creates a text post and returns it with Arabic content intact', async () => {
    const res = await ctx.http()
      .post('/posts')
      .set(auth(author))
      .send({
        topicId, type: PostType.TEXT,
        title: 'ما رأيكم في الحوسبة السحابية داخل المملكة؟',
        content: 'أبحث عن تجارب فعلية مع مراكز البيانات المحلية.',
      })
      .expect(201);

    expect(res.body.title).toContain('الحوسبة السحابية');
    expect(res.body.author.username).toBe(author.username);
    expect(res.body.topic.nameAr).toBe('تقنية');
  });

  it('rejects a link post with no URL', async () => {
    const res = await ctx.http()
      .post('/posts')
      .set(auth(author))
      .send({ topicId, type: PostType.LINK, title: 'رابط بدون عنوان' })
      .expect(400);
    expect(res.body.error.code).toBe('post.invalid_payload');
  });

  it('threads comments and enforces the reply relationship', async () => {
    const post = await ctx.http()
      .post('/posts')
      .set(auth(author))
      .send({ topicId, type: PostType.TEXT, title: 'سؤال', content: 'نص السؤال' })
      .expect(201);

    const parent = await ctx.http()
      .post(`/posts/${post.body.id}/comments`)
      .set(auth(reader))
      .send({ content: 'تعليق أول' })
      .expect(201);

    await ctx.http()
      .post(`/posts/${post.body.id}/comments`)
      .set(auth(author))
      .send({ content: 'رد على التعليق', parentCommentId: parent.body.id })
      .expect(201);

    const thread = await ctx.http().get(`/posts/${post.body.id}/comments`).expect(200);
    expect(thread.body.items).toHaveLength(1);
    expect(thread.body.items[0].replies).toHaveLength(1);
    expect(thread.body.items[0].replies[0].depth).toBe(1);

    const refreshed = await ctx.http().get(`/posts/${post.body.id}`).expect(200);
    expect(refreshed.body.commentCount).toBe(2);
  });

  it('applies votes to score, karma and the viewer state', async () => {
    const post = await ctx.http()
      .post('/posts')
      .set(auth(author))
      .send({ topicId, type: PostType.TEXT, title: 'تصويت', content: 'محتوى' })
      .expect(201);

    const up = await ctx.http()
      .post(`/posts/${post.body.id}/vote`)
      .set(auth(reader))
      .send({ value: 1 })
      .expect(201);
    expect(up.body).toMatchObject({ score: 1, upvotes: 1, viewerVote: 1 });

    const down = await ctx.http()
      .post(`/posts/${post.body.id}/vote`)
      .set(auth(reader))
      .send({ value: -1 })
      .expect(201);
    expect(down.body).toMatchObject({ score: -1, upvotes: 0, downvotes: 1 });

    const cleared = await ctx.http()
      .post(`/posts/${post.body.id}/vote`)
      .set(auth(reader))
      .send({ value: 0 })
      .expect(201);
    expect(cleared.body).toMatchObject({ score: 0, viewerVote: 0 });

    const profile = await ctx.http().get(`/users/${author.username}`).expect(200);
    expect(profile.body.postKarma).toBe(0);
  });

  it('shows posts from followed topics in the home feed, and nothing before following', async () => {
    const fresh = await ctx.signIn('feed@example.sa');

    const before = await ctx.http().get('/feed').set(auth(fresh)).expect(200);
    expect(before.body.items).toHaveLength(0);

    await ctx.http().post(`/topics/${topicId}/follow`).set(auth(fresh)).expect(201);
    const after = await ctx.http().get('/feed').set(auth(fresh)).expect(200);
    expect(after.body.items.length).toBeGreaterThan(0);
    expect(after.body.items[0].topic.id).toBe(topicId);
  });

  it('surfaces posts from followed users even in unfollowed topics', async () => {
    const follower = await ctx.signIn('follows-user@example.sa');
    await ctx.http().post(`/users/${author.username}/follow`).set(auth(follower)).expect(201);

    const feed = await ctx.http().get('/feed').set(auth(follower)).expect(200);
    expect(feed.body.items.length).toBeGreaterThan(0);
    expect(feed.body.items.every((p: any) => p.author.username === author.username)).toBe(true);
  });

  it('rolls subtopic posts up into the parent topic listing', async () => {
    await ctx.http()
      .post('/posts')
      .set(auth(author))
      .send({ topicId: subtopicId, type: PostType.TEXT, title: 'منشور فرعي', content: 'محتوى' })
      .expect(201);

    const listing = await ctx.http()
      .get(`/topics/${topicId}/posts`)
      .query({ sort: FeedSort.NEW })
      .expect(200);
    expect(listing.body.items.some((p: any) => p.topic.id === subtopicId)).toBe(true);
  });

  it('lets only the author edit or delete their own post', async () => {
    const post = await ctx.http()
      .post('/posts')
      .set(auth(author))
      .send({ topicId, type: PostType.TEXT, title: 'ملكية', content: 'محتوى' })
      .expect(201);

    await ctx.http()
      .patch(`/posts/${post.body.id}`)
      .set(auth(reader))
      .send({ title: 'عنوان مخطوف' })
      .expect(403);

    const edited = await ctx.http()
      .patch(`/posts/${post.body.id}`)
      .set(auth(author))
      .send({ title: 'عنوان محدث' })
      .expect(200);
    expect(edited.body.title).toBe('عنوان محدث');
    expect(edited.body.editedAt).toBeTruthy();

    await ctx.http().delete(`/posts/${post.body.id}`).set(auth(author)).expect(200);
    await ctx.http().get(`/posts/${post.body.id}`).expect(404);
  });

  it('suggests topics the user does not already follow', async () => {
    const explorer = await ctx.signIn('explorer@example.sa');
    await ctx.http().post(`/topics/${topicId}/follow`).set(auth(explorer)).expect(201);

    const res = await ctx.http().get('/topics/suggested').set(auth(explorer)).expect(200);
    expect(res.body.items.every((t: any) => t.id !== topicId)).toBe(true);
  });

  it('searches posts in Arabic through the database fallback', async () => {
    const res = await ctx.http().get('/search').query({ q: 'الحوسبة' }).expect(200);
    expect(res.body.engine).toBe('database');
    expect(res.body.posts.length).toBeGreaterThan(0);
  });
});

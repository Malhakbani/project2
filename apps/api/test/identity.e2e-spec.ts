import { AdminRole, EntitlementType } from '../src/common/enums';
import { USERNAME_CHANGE_PRODUCT_ID } from '../src/modules/entitlements/entitlements.service';
import { User } from '../src/database/entities';
import { auth, createTestContext, TestContext, TestUser } from './utils';

describe('Username changes, settings and follows (spec §4.1, §4.4)', () => {
  let ctx: TestContext;
  let user: TestUser;

  /** Cooldowns are 30 days; tests rewind the clock instead of waiting. */
  const rewindCooldown = async (userId: string, days = 31) => {
    const repo = ctx.dataSource.getRepository(User);
    await repo.update(
      { id: userId },
      { usernameChangedAt: new Date(Date.now() - days * 86_400_000) },
    );
  };

  beforeAll(async () => {
    ctx = await createTestContext();
    user = await ctx.signIn('identity@example.sa');
  });

  afterAll(async () => { await ctx.close(); });

  it('quotes the first change as free', async () => {
    const res = await ctx.http().get('/me/username').set(auth(user)).expect(200);
    expect(res.body).toMatchObject({
      changesUsed: 0, requiresPurchase: false, onCooldown: false, cooldownDays: 30,
    });
  });

  it('allows the first change and then blocks on the 30-day cooldown', async () => {
    const changed = await ctx.http()
      .patch('/me/username')
      .set(auth(user))
      .send({ username: 'quiet_reader' })
      .expect(200);
    expect(changed.body.username).toBe('quiet_reader');
    expect(changed.body.nextChange.requiresPurchase).toBe(true);

    const blocked = await ctx.http()
      .patch('/me/username')
      .set(auth(user))
      .send({ username: 'another_handle' })
      .expect(403);
    expect(blocked.body.error.code).toBe('user.username_cooldown');
  });

  it('requires a purchase for the second change once the cooldown lapses', async () => {
    await rewindCooldown(user.id);

    const payment = await ctx.http()
      .patch('/me/username')
      .set(auth(user))
      .send({ username: 'second_handle' })
      .expect(402);
    expect(payment.body.error.code).toBe('user.username_payment_required');
    expect(payment.body.error.details.productId).toBe(USERNAME_CHANGE_PRODUCT_ID);

    await ctx.http()
      .post('/purchases')
      .set(auth(user))
      .send({ productId: USERNAME_CHANGE_PRODUCT_ID, transactionId: 'txn-001' })
      .expect(201);

    const changed = await ctx.http()
      .patch('/me/username')
      .set(auth(user))
      .send({ username: 'second_handle' })
      .expect(200);
    expect(changed.body.username).toBe('second_handle');

    // The credit is consumed: a third change needs a new purchase.
    await rewindCooldown(user.id);
    await ctx.http()
      .patch('/me/username')
      .set(auth(user))
      .send({ username: 'third_handle' })
      .expect(402);
  });

  it('ignores a replayed StoreKit transaction', async () => {
    const first = await ctx.http()
      .post('/purchases')
      .set(auth(user))
      .send({ productId: USERNAME_CHANGE_PRODUCT_ID, transactionId: 'txn-replay' })
      .expect(201);
    const replay = await ctx.http()
      .post('/purchases')
      .set(auth(user))
      .send({ productId: USERNAME_CHANGE_PRODUCT_ID, transactionId: 'txn-replay' })
      .expect(201);
    expect(replay.body.id).toBe(first.body.id);

    const entitlements = await ctx.http().get('/purchases').set(auth(user)).expect(200);
    const active = entitlements.body.items.filter(
      (e: any) => e.type === EntitlementType.USERNAME_CHANGE && e.status === 'active',
    );
    expect(active).toHaveLength(1);
  });

  it('blocks impersonation-prone and malformed usernames', async () => {
    const other = await ctx.signIn('blocklist@example.sa');

    for (const username of ['almajlis_team', 'site_admin', 'official_news']) {
      const res = await ctx.http()
        .patch('/me/username')
        .set(auth(other))
        .send({ username })
        .expect(400);
      expect(res.body.error.code).toBe('user.username_blocked');
    }

    const malformed = await ctx.http()
      .patch('/me/username')
      .set(auth(other))
      .send({ username: 'has spaces!' })
      .expect(400);
    expect(malformed.body.error.code).toBe('user.username_invalid');
  });

  it('enforces case-insensitive uniqueness', async () => {
    const other = await ctx.signIn('unique@example.sa');
    const res = await ctx.http()
      .patch('/me/username')
      .set(auth(other))
      .send({ username: 'Second_Handle' })
      .expect(409);
    expect(res.body.error.code).toBe('user.username_taken');

    const availability = await ctx.http().get('/usernames/second_handle/available').expect(200);
    expect(availability.body.available).toBe(false);
  });

  it('stores language and notification preferences', async () => {
    const res = await ctx.http()
      .patch('/me')
      .set(auth(user))
      .send({
        languagePref: 'en',
        bio: 'Riyadh-based reader',
        notifications: { trending: false, mentions: true },
      })
      .expect(200);

    expect(res.body.languagePref).toBe('en');
    expect(res.body.notifications).toMatchObject({ trending: false, mentions: true, push: true });
    expect(res.body.bio).toBe('Riyadh-based reader');
  });

  it('follows and unfollows other users without exposing their email', async () => {
    const target = await ctx.signIn('followed@example.sa');
    await ctx.http().post(`/users/${target.username}/follow`).set(auth(user)).expect(201);

    const profile = await ctx.http()
      .get(`/users/${target.username}`)
      .set(auth(user))
      .expect(200);
    expect(profile.body.isFollowing).toBe(true);
    expect(profile.body.followerCount).toBe(1);
    expect(profile.body.email).toBeUndefined();

    await ctx.http().delete(`/users/${target.username}/follow`).set(auth(user)).expect(200);
    const after = await ctx.http().get(`/users/${target.username}`).set(auth(user)).expect(200);
    expect(after.body.isFollowing).toBe(false);
  });

  it('refuses self-follows', async () => {
    const me = await ctx.http().get('/me').set(auth(user)).expect(200);
    const res = await ctx.http()
      .post(`/users/${me.body.username}/follow`)
      .set(auth(user))
      .expect(400);
    expect(res.body.error.code).toBe('user.cannot_follow_self');
  });

  it('lets an admin grant a username-change credit', async () => {
    const admin = await ctx.signIn('grant-admin@almajlis.sa');
    await ctx.makeAdmin(admin.id, AdminRole.USER_ADMIN);
    const refreshed = await ctx.signIn('grant-admin@almajlis.sa');
    const target = await ctx.signIn('granted@example.sa');

    await ctx.http()
      .post(`/admin/users/${target.id}/entitlements`)
      .set(auth(refreshed))
      .send({ type: EntitlementType.USERNAME_CHANGE, note: 'دعم فني' })
      .expect(201);

    const entitlements = await ctx.http().get('/purchases').set(auth(target)).expect(200);
    expect(entitlements.body.items[0]).toMatchObject({ source: 'grant', status: 'active' });
  });
});

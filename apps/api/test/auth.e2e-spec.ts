import { createTestContext, auth, TestContext } from './utils';

describe('Auth & identity (spec §4.1)', () => {
  let ctx: TestContext;

  beforeAll(async () => { ctx = await createTestContext(); });
  afterAll(async () => { await ctx.close(); });

  it('creates a pseudonymous account with a generated username on first verify', async () => {
    const user = await ctx.signIn('first@example.sa');
    expect(user.username).toMatch(/^[a-z]+_[a-z]+_\d+$/);
    expect(user.id).toBeTruthy();
  });

  it('rejects a wrong code and accepts the right one', async () => {
    const address = 'wrongcode@example.sa';
    await ctx.http().post('/auth/otp/request').send({ email: address }).expect(201);
    const bad = await ctx.http()
      .post('/auth/otp/verify')
      .send({ email: address, code: '000000' })
      .expect(400);
    expect(bad.body.error.code).toBe('auth.otp_invalid');

    const good = await ctx.http()
      .post('/auth/otp/verify')
      .send({ email: address, code: ctx.email.codes.get(address) })
      .expect(201);
    expect(good.body.isNewUser).toBe(true);
  });

  it('returns the same account on a second sign-in', async () => {
    const first = await ctx.signIn('returning@example.sa');
    const second = await ctx.signIn('returning@example.sa');
    expect(second.id).toBe(first.id);
    expect(second.username).toBe(first.username);
  });

  it('errors are bilingual and language-aware', async () => {
    const res = await ctx.http()
      .post('/auth/otp/verify')
      .set('Accept-Language', 'ar')
      .send({ email: 'nobody@example.sa', code: '123456' })
      .expect(400);
    expect(res.body.error.messageAr).toBeTruthy();
    expect(res.body.error.messageEn).toBeTruthy();
    expect(res.body.error.message).toBe(res.body.error.messageAr);
  });

  it('never exposes email on a public profile, only to the account owner', async () => {
    const user = await ctx.signIn('private@example.sa');

    const me = await ctx.http().get('/me').set(auth(user)).expect(200);
    expect(me.body.email).toBe('private@example.sa');

    const publicProfile = await ctx.http().get(`/users/${user.username}`).expect(200);
    expect(publicProfile.body.email).toBeUndefined();
    expect(JSON.stringify(publicProfile.body)).not.toContain('private@example.sa');
  });

  it('rotates refresh tokens and invalidates the used one', async () => {
    const user = await ctx.signIn('rotate@example.sa');
    const refreshed = await ctx.http()
      .post('/auth/refresh')
      .send({ refreshToken: user.refreshToken })
      .expect(201);
    expect(refreshed.body.accessToken).toBeTruthy();

    await ctx.http()
      .post('/auth/refresh')
      .send({ refreshToken: user.refreshToken })
      .expect(401);
  });

  it('rejects protected routes without a token', async () => {
    await ctx.http().get('/me').expect(401);
  });
});

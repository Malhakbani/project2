const bool = (v: string | undefined, fallback = false) =>
  v === undefined ? fallback : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
const int = (v: string | undefined, fallback: number) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};

export default () => ({
  env: process.env.NODE_ENV ?? 'development',
  port: int(process.env.PORT, 3000),
  apiPrefix: process.env.API_PREFIX ?? 'api/v1',
  corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),

  db: {
    type: (process.env.DB_TYPE ?? 'postgres') as 'postgres' | 'sqlite',
    host: process.env.DB_HOST ?? 'localhost',
    port: int(process.env.DB_PORT, 5432),
    username: process.env.DB_USER ?? 'almajlis',
    password: process.env.DB_PASSWORD ?? 'almajlis',
    database: process.env.DB_NAME ?? 'almajlis',
    ssl: bool(process.env.DB_SSL),
    synchronize: bool(process.env.DB_SYNCHRONIZE),
    logging: bool(process.env.DB_LOGGING),
  },

  auth: {
    jwtSecret: process.env.JWT_SECRET ?? 'dev-secret-do-not-use-in-production',
    accessTtl: int(process.env.JWT_ACCESS_TTL, 900),
    refreshTtl: int(process.env.JWT_REFRESH_TTL, 2592000),
    otpTtlSeconds: int(process.env.OTP_TTL_SECONDS, 600),
    otpMaxAttempts: int(process.env.OTP_MAX_ATTEMPTS, 5),
    otpResendCooldownSeconds: int(process.env.OTP_RESEND_COOLDOWN_SECONDS, 60),
  },

  redis: {
    enabled: bool(process.env.REDIS_ENABLED),
    url: process.env.REDIS_URL ?? 'redis://localhost:6379',
  },

  search: {
    enabled: bool(process.env.MEILI_ENABLED),
    host: process.env.MEILI_HOST ?? 'http://localhost:7700',
    apiKey: process.env.MEILI_API_KEY ?? '',
  },

  email: {
    provider: (process.env.EMAIL_PROVIDER ?? 'console') as 'console' | 'resend',
    resendApiKey: process.env.RESEND_API_KEY ?? '',
    from: process.env.EMAIL_FROM ?? 'Al Majlis <no-reply@almajlis.sa>',
  },

  push: {
    provider: (process.env.PUSH_PROVIDER ?? 'console') as 'console' | 'apns',
    keyId: process.env.APNS_KEY_ID ?? '',
    teamId: process.env.APNS_TEAM_ID ?? '',
    bundleId: process.env.APNS_BUNDLE_ID ?? 'sa.almajlis.app',
    privateKey: (process.env.APNS_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
    production: bool(process.env.APNS_PRODUCTION),
  },

  rules: {
    usernameChangeCooldownDays: int(process.env.USERNAME_CHANGE_COOLDOWN_DAYS, 30),
    usernameFreeChanges: int(process.env.USERNAME_FREE_CHANGES, 1),
    appealWindowDays: int(process.env.APPEAL_WINDOW_DAYS, 14),
    maxCommentDepth: int(process.env.MAX_COMMENT_DEPTH, 8),
  },
});


export type AppConfiguration = ReturnType<typeof import('./configuration').default>;

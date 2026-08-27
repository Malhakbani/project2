import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/exception.filter';
import { AdminRole, Language, ModeratorPermission } from '../src/common/enums';
import { AdminAssignment } from '../src/database/entities';
import { EmailService } from '../src/providers/email.service';
import { ModeratorsService } from '../src/modules/topics/moderators.service';

/** Captures OTP codes instead of sending them, so tests can complete sign-in. */
export class FakeEmailService {
  readonly codes = new Map<string, string>();
  readonly alerts: string[] = [];

  async sendOtp(to: string, code: string) {
    this.codes.set(to, code);
  }

  async sendSecurityAlert(to: string, context: string) {
    this.alerts.push(`${to}:${context}`);
  }
}

export interface TestContext {
  app: INestApplication;
  http: () => ReturnType<typeof request>;
  email: FakeEmailService;
  dataSource: DataSource;
  signIn(email: string): Promise<TestUser>;
  makeAdmin(userId: string, role?: AdminRole): Promise<void>;
  makeModerator(topicId: string, userId: string, permissions?: ModeratorPermission[]): Promise<void>;
  close(): Promise<void>;
}

export interface TestUser {
  id: string;
  username: string;
  email: string;
  accessToken: string;
  refreshToken: string;
}

export async function createTestContext(): Promise<TestContext> {
  const email = new FakeEmailService();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EmailService)
    .useValue(email)
    .compile();

  const app = moduleRef.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();

  const dataSource = app.get(DataSource);
  const http = () => request(app.getHttpServer());

  return {
    app,
    http,
    email,
    dataSource,
    async signIn(address: string): Promise<TestUser> {
      await http()
        .post('/auth/otp/request')
        .send({ email: address, language: Language.AR })
        .expect(201);
      const code = email.codes.get(address);
      const res = await http()
        .post('/auth/otp/verify')
        .send({ email: address, code })
        .expect(201);
      return {
        id: res.body.user.id,
        username: res.body.user.username,
        email: address,
        accessToken: res.body.accessToken,
        refreshToken: res.body.refreshToken,
      };
    },
    async makeAdmin(userId: string, role: AdminRole = AdminRole.SUPER_ADMIN) {
      const repo = dataSource.getRepository(AdminAssignment);
      await repo.save(repo.create({ userId, role }));
    },
    async makeModerator(topicId: string, userId: string, permissions?: ModeratorPermission[]) {
      await app.get(ModeratorsService).grant(
        topicId,
        userId,
        permissions ?? Object.values(ModeratorPermission),
      );
    },
    async close() {
      await app.close();
    },
  };
}

export const auth = (user: TestUser) => ({ Authorization: `Bearer ${user.accessToken}` });

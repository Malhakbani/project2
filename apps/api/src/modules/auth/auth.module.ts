import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminAssignment, OtpCode, Session, User } from '../../database/entities';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AdminGuard } from './guards/admin.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { TokenService } from './token.service';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([User, OtpCode, Session, AdminAssignment]),
    UsersModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('auth.jwtSecret'),
        signOptions: { issuer: 'almajlis', audience: 'almajlis-clients' },
        verifyOptions: { issuer: 'almajlis', audience: 'almajlis-clients' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenService,
    JwtAuthGuard,
    AdminGuard,
    // Authentication runs on every route; @Public() opts an endpoint out.
    // Registered here (not in AppModule) so the guard can inject repositories.
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
  ],
  exports: [AuthService, TokenService, JwtAuthGuard, AdminGuard, JwtModule],
})
export class AuthModule {}

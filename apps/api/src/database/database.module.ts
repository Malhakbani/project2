import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ENTITIES } from './entities';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const db = config.get('db');
        if (db.type === 'sqlite') {
          return {
            type: 'sqlite' as const,
            database: process.env.DB_NAME ?? ':memory:',
            entities: ENTITIES,
            synchronize: true,
            logging: db.logging,
          };
        }
        return {
          type: 'postgres' as const,
          host: db.host,
          port: db.port,
          username: db.username,
          password: db.password,
          database: db.database,
          ssl: db.ssl ? { rejectUnauthorized: false } : false,
          entities: ENTITIES,
          migrations: [__dirname + '/migrations/*.{ts,js}'],
          synchronize: db.synchronize,
          logging: db.logging,
        };
      },
    }),
  ],
})
export class DatabaseModule {}

import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { ENTITIES } from './entities';

/** Used by the TypeORM CLI for migration generation/execution. */
export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER ?? 'almajlis',
  password: process.env.DB_PASSWORD ?? 'almajlis',
  database: process.env.DB_NAME ?? 'almajlis',
  entities: ENTITIES,
  migrations: [__dirname + '/migrations/*.{ts,js}'],
});

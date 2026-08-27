/** Portable column types: PostgreSQL in production, SQLite for the test suite. */
const isPostgres = (process.env.DB_TYPE ?? 'postgres') === 'postgres';

export const TIMESTAMP_TYPE = isPostgres ? 'timestamptz' : 'datetime';
export const JSON_TYPE = isPostgres ? 'jsonb' : 'simple-json';
export const TEXT_TYPE = 'text';
export const FLOAT_TYPE = isPostgres ? 'double precision' : 'float';

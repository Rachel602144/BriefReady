import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';

const shared = globalThis as unknown as { briefPool?: Pool; briefPoolUsedAt?: number; briefTables?: Map<string, Promise<unknown>> };
/** A serverless host pauses the server between visits, and its open connections die while it sleeps. After a quiet spell we open new ones. */
const REUSE_CONNECTIONS_FOR_MS = 5_000;

export const isDatabaseConfigured = () => Boolean(process.env.DATABASE_URL?.trim());

/** Links are the only key to a brief, so their last part is long and random. */
export const newId = () => randomBytes(24).toString('base64url');
export const isId = (id: string) => /^[A-Za-z0-9_-]{32}$/.test(id);

export function freshPool(): Pool {
  const now = Date.now();
  if (shared.briefPool && now - (shared.briefPoolUsedAt ?? 0) > REUSE_CONNECTIONS_FOR_MS) {
    shared.briefPool.end().catch(() => {});
    shared.briefPool = undefined;
  }
  if (!shared.briefPool) {
    shared.briefPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 3,
      connectionTimeoutMillis: 6_000,
      query_timeout: 6_000,
      idleTimeoutMillis: 4_000,
    });
    // Without this, a connection that breaks while nobody uses it would stop the whole server.
    shared.briefPool.on('error', (error) => console.warn('[database] idle connection lost:', error.message));
  }
  shared.briefPoolUsedAt = now;
  return shared.briefPool;
}

/** The database with a table that is sure to exist. CREATE TABLE runs once per server start. If it fails, the next request tries again. */
export async function databaseWith(createTable: string): Promise<Pool> {
  const pool = freshPool();
  const tables = (shared.briefTables ??= new Map());
  if (!tables.has(createTable)) {
    tables.set(createTable, pool.query(createTable).catch((error: unknown) => {
      tables.delete(createTable);
      throw error;
    }));
  }
  await tables.get(createTable);
  return pool;
}

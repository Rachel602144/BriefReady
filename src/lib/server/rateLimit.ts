import { createHmac } from 'node:crypto';
import type { Pool } from 'pg';
import { freshPool, isDatabaseConfigured } from '@/lib/server/db';

const CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS rate_limits (
    key text NOT NULL,
    created_at timestamptz NOT NULL
  );
  CREATE INDEX IF NOT EXISTS rate_limits_key_created_at ON rate_limits (key, created_at);
  CREATE INDEX IF NOT EXISTS rate_limits_created_at ON rate_limits (created_at);`;

/** Fallback in-memory store used when DATABASE_URL is not configured or temporarily unreachable. */
const visits = new Map<string, number[]>();
const LARGEST_TABLE = 5_000;
const RATE_LIMIT_TIMEOUT_MS = 1_000;
const shared = globalThis as unknown as { rateLimitTable?: Promise<unknown> };

function rateLimitKey(visitor: string, action: string): string {
  const secret = process.env.DATABASE_URL?.trim() || 'briefready-rate-limit';
  const hashedVisitor = createHmac('sha256', secret).update(visitor).digest('hex');
  return `${action}:${hashedVisitor}`;
}

function isAllowedInMemory(key: string, limit: number, windowMs: number, now: number): boolean {
  const recent = (visits.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) {
    visits.set(key, recent);
    return false;
  }
  recent.push(now);
  visits.set(key, recent);
  if (visits.size > LARGEST_TABLE) {
    for (const [oldKey, times] of visits) if (times.every((time) => now - time >= windowMs)) visits.delete(oldKey);
  }
  return true;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function ensureRateLimitTable(pool: Pool): Promise<void> {
  shared.rateLimitTable ??= pool.query(CREATE_TABLE).catch((error: unknown) => {
    shared.rateLimitTable = undefined;
    throw error;
  });
  await shared.rateLimitTable;
}

async function isAllowedInDatabase(pool: Pool, key: string, limit: number, windowMs: number, now: number): Promise<boolean> {
  await ensureRateLimitTable(pool);
  const cutoff = new Date(now - windowMs);
  const current = new Date(now);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    // Serialize concurrent requests for the same visitor/action key across server instances.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [key]);
    await client.query('DELETE FROM rate_limits WHERE created_at <= $1', [cutoff]);
    const { rows } = await client.query<{ count: number }>('SELECT count(*)::int AS count FROM rate_limits WHERE key = $1', [key]);
    const count = rows[0]?.count ?? 0;
    if (count >= limit) {
      await client.query('COMMIT');
      return false;
    }
    await client.query('INSERT INTO rate_limits (key, created_at) VALUES ($1, $2)', [key, current]);
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Checks whether a visitor may perform an action within the sliding window.
 * Counts in Postgres using a hashed visitor ID when DATABASE_URL is configured;
 * falls back to in-memory counting if no database is configured, or if it fails or takes over 1s.
 */
export async function isAllowed(
  visitor: string,
  action: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
  pool?: Pool,
  timeoutMs = RATE_LIMIT_TIMEOUT_MS,
): Promise<boolean> {
  const key = rateLimitKey(visitor, action);
  if (!pool && !isDatabaseConfigured()) {
    return isAllowedInMemory(key, limit, windowMs, now);
  }
  const dbCheck = isAllowedInDatabase(pool ?? freshPool(), key, limit, windowMs, now);
  dbCheck.catch(() => {});
  try {
    return await withTimeout(dbCheck, timeoutMs);
  } catch (error) {
    console.warn('[rateLimit] database check failed, using memory:', error instanceof Error ? error.message : 'unknown error');
    return isAllowedInMemory(key, limit, windowMs, now);
  }
}

export function visitorOf(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}

/** Test helper to reset in-memory and cached table state between unit tests. */
export function _resetRateLimitForTests(): void {
  visits.clear();
  shared.rateLimitTable = undefined;
}

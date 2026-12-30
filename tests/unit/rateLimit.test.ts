import type { Pool } from 'pg';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetRateLimitForTests, isAllowed, visitorOf } from '@/lib/server/rateLimit';

interface RateLimitRow {
  key: string;
  createdAt: number;
}

/** Minimal in-memory Postgres Pool double that tracks rate_limits rows and transaction calls. */
function createFakePool(options?: { failOnQuery?: boolean; hang?: boolean }) {
  const rows: RateLimitRow[] = [];
  const queries: string[] = [];
  let inTransaction = false;
  let released = 0;

  const runQuery = async (sql: string, params: unknown[] = []) => {
    queries.push(sql);
    if (options?.hang) {
      await new Promise(() => {});
    }
    if (options?.failOnQuery && !sql.startsWith('ROLLBACK')) {
      throw new Error('connection lost');
    }
    if (sql.trimStart().startsWith('CREATE TABLE')) return { rows: [] };
    if (sql === 'BEGIN') {
      inTransaction = true;
      return { rows: [] };
    }
    if (sql === 'COMMIT') {
      inTransaction = false;
      return { rows: [] };
    }
    if (sql === 'ROLLBACK') {
      inTransaction = false;
      return { rows: [] };
    }
    if (sql.includes('pg_advisory_xact_lock')) {
      expect(inTransaction).toBe(true);
      return { rows: [] };
    }
    if (sql.startsWith('DELETE FROM rate_limits WHERE created_at <=')) {
      const [cutoff] = params as [Date];
      const cutoffMs = cutoff.getTime();
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        const row = rows[i];
        if (row && row.createdAt <= cutoffMs) rows.splice(i, 1);
      }
      return { rows: [] };
    }
    if (sql.startsWith('SELECT count(*)')) {
      const [key] = params as [string];
      const count = rows.filter((row) => row.key === key).length;
      return { rows: [{ count }] };
    }
    if (sql.startsWith('INSERT INTO rate_limits')) {
      const [key, current] = params as [string, Date];
      rows.push({ key, createdAt: current.getTime() });
      return { rows: [] };
    }
    throw new Error(`Unexpected SQL: ${sql}`);
  };

  const pool = {
    query: runQuery,
    connect: async () => {
      if (options?.hang) {
        await new Promise(() => {});
      }
      return {
        query: runQuery,
        release: () => {
          released += 1;
        },
      };
    },
  } as unknown as Pool;

  return { pool, rows, queries, getReleased: () => released };
}

describe('rateLimit', () => {
  beforeEach(() => {
    _resetRateLimitForTests();
    delete process.env.DATABASE_URL;
  });

  it('extracts visitor IP from headers with fallback', () => {
    expect(visitorOf(new Request('https://example.com', { headers: { 'x-forwarded-for': '203.0.113.1, 10.0.0.1' } }))).toBe('203.0.113.1');
    expect(visitorOf(new Request('https://example.com', { headers: { 'x-real-ip': '198.51.100.2' } }))).toBe('198.51.100.2');
    expect(visitorOf(new Request('https://example.com'))).toBe('unknown');
  });

  it('enforces the sliding window in memory when no database is configured', async () => {
    const start = 1_000_000;
    for (let i = 0; i < 12; i += 1) {
      expect(await isAllowed('1.2.3.4', 'ai', 12, 600_000, start + i * 1_000)).toBe(true);
    }
    expect(await isAllowed('1.2.3.4', 'ai', 12, 600_000, start + 20_000)).toBe(false);
    // Different action or visitor is unaffected.
    expect(await isAllowed('1.2.3.4', 'review', 60, 600_000, start + 20_000)).toBe(true);
    expect(await isAllowed('5.6.7.8', 'ai', 12, 600_000, start + 20_000)).toBe(true);
    // After window passes for the earliest entry, one slot opens up.
    expect(await isAllowed('1.2.3.4', 'ai', 12, 600_000, start + 600_000)).toBe(true);
  });

  it('counts AI reviews in Postgres with hashed IPs and prunes all expired rows', async () => {
    process.env.DATABASE_URL = 'postgres://user:pass@localhost:5432/briefready';
    const db = createFakePool();
    const start = 2_000_000;

    // Another visitor makes a request early, then never comes back.
    expect(await isAllowed('1.1.1.1', 'ai', 12, 600_000, start - 5_000, db.pool)).toBe(true);

    // First 6 requests on "instance A"
    for (let i = 0; i < 6; i += 1) {
      expect(await isAllowed('9.9.9.9', 'ai', 12, 600_000, start + i * 1_000, db.pool)).toBe(true);
    }

    // Clear in-memory state to simulate another serverless instance sharing the same Postgres DB.
    _resetRateLimitForTests();

    // Next 6 requests on "instance B"
    for (let i = 6; i < 12; i += 1) {
      expect(await isAllowed('9.9.9.9', 'ai', 12, 600_000, start + i * 1_000, db.pool)).toBe(true);
    }

    // Raw IP addresses must never be stored in rate_limits.
    expect(db.rows.every((row) => !row.key.includes('9.9.9.9') && !row.key.includes('1.1.1.1'))).toBe(true);
    expect(db.rows.every((row) => /^ai:[a-f0-9]{64}$/.test(row.key))).toBe(true);

    // 13th request is blocked because Postgres holds all 12 rows for 9.9.9.9.
    expect(await isAllowed('9.9.9.9', 'ai', 12, 600_000, start + 15_000, db.pool)).toBe(false);
    expect(db.rows).toHaveLength(13);
    expect(db.getReleased()).toBe(14);

    // Once the window passes, expired rows for BOTH 1.1.1.1 and 9.9.9.9 are pruned.
    expect(await isAllowed('9.9.9.9', 'ai', 12, 600_000, start + 600_000, db.pool)).toBe(true);
    expect(db.rows).toHaveLength(12);
  });

  it('rolls back and falls back to memory if the database query fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = createFakePool({ failOnQuery: true });

    expect(await isAllowed('7.7.7.7', 'ai', 1, 60_000, 5_000, db.pool)).toBe(true);
    expect(await isAllowed('7.7.7.7', 'ai', 1, 60_000, 5_100, db.pool)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('gives up and falls back to memory when the database hangs past timeoutMs', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = createFakePool({ hang: true });

    expect(await isAllowed('8.8.8.8', 'ai', 1, 60_000, 5_000, db.pool, 20)).toBe(true);
    expect(await isAllowed('8.8.8.8', 'ai', 1, 60_000, 5_100, db.pool, 20)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});

import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';
import type { BriefChanges } from '@/lib/brief/changes';
import type { Review } from '@/lib/review/types';

const CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS briefs (
    id text PRIMARY KEY, request text NOT NULL, review jsonb NOT NULL, changes jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS briefs_updated_at ON briefs (updated_at);`;
export const DAYS_KEPT = 90;

export interface SavedBrief {
  id: string;
  review: Review;
  changes: BriefChanges;
  updatedAt: string;
}

const shared = globalThis as unknown as { briefPool?: Pool; briefPoolUsedAt?: number; briefTable?: Promise<unknown> };
/** A serverless host pauses the server between visits, and its open connections die while it sleeps. After a quiet spell we open new ones. */
const REUSE_CONNECTIONS_FOR_MS = 5_000;

function freshPool(): Pool {
  const now = Date.now();
  if (shared.briefPool && now - (shared.briefPoolUsedAt ?? 0) > REUSE_CONNECTIONS_FOR_MS) {
    shared.briefPool.end().catch(() => {});
    shared.briefPool = undefined;
  }
  if (!shared.briefPool) {
    shared.briefPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, connectionTimeoutMillis: 6_000, query_timeout: 6_000, idleTimeoutMillis: 4_000 });
    // Without this, a connection that breaks while nobody uses it would stop the whole server.
    shared.briefPool.on('error', (error) => console.warn('[database] idle connection lost:', error.message));
  }
  shared.briefPoolUsedAt = now;
  return shared.briefPool;
}

export const isDatabaseConfigured = () => Boolean(process.env.DATABASE_URL?.trim());
export const isBriefId = (id: string) => /^[A-Za-z0-9_-]{32}$/.test(id);

async function database(): Promise<Pool> {
  const pool = freshPool();
  // CREATE TABLE runs once per server start. If it fails, the next request tries again.
  shared.briefTable ??= pool.query(CREATE_TABLE).catch((error: unknown) => {
    shared.briefTable = undefined;
    throw error;
  });
  await shared.briefTable;
  return pool;
}

export async function createBrief(review: Review, changes: BriefChanges): Promise<string> {
  const pool = await database();
  const id = randomBytes(24).toString('base64url');
  await pool.query('INSERT INTO briefs (id, request, review, changes) VALUES ($1, $2, $3, $4)', [id, review.request, JSON.stringify(review), JSON.stringify(changes)]);
  await pool.query(`DELETE FROM briefs WHERE updated_at < now() - interval '${DAYS_KEPT} days'`);
  return id;
}

export async function readBrief(id: string): Promise<SavedBrief | null> {
  const pool = await database();
  const { rows } = await pool.query<{ review: Review; changes: BriefChanges; updated_at: Date }>('SELECT review, changes, updated_at FROM briefs WHERE id = $1', [id]);
  const row = rows[0];
  return row ? { id, review: row.review, changes: row.changes, updatedAt: row.updated_at.toISOString() } : null;
}

/** Only the person's changes can be updated. The message and the first review stay as they were. */
export async function updateChanges(id: string, changes: BriefChanges): Promise<boolean> {
  const pool = await database();
  const { rowCount } = await pool.query('UPDATE briefs SET changes = $2, updated_at = now() WHERE id = $1', [id, JSON.stringify(changes)]);
  return rowCount === 1;
}

export async function deleteBrief(id: string): Promise<boolean> {
  const pool = await database();
  const { rowCount } = await pool.query('DELETE FROM briefs WHERE id = $1', [id]);
  return rowCount === 1;
}

export async function pingDatabase(): Promise<void> {
  await (await database()).query('SELECT 1');
}

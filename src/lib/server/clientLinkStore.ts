import type { ClientAnswers, ClientQuestion } from '@/lib/brief/clientLink';
import { databaseWith, newId } from '@/lib/server/db';

const CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS client_links (
    id text PRIMARY KEY, owner_key text NOT NULL, request text NOT NULL, questions jsonb NOT NULL,
    answers jsonb NOT NULL DEFAULT '{}', opened_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS client_links_created_at ON client_links (created_at);`;
export const LINK_DAYS = 30;
const IS_ACTIVE = `created_at > now() - interval '${LINK_DAYS} days'`;
const database = () => databaseWith(CREATE_TABLE);

export async function createLink(request: string, questions: ClientQuestion[]): Promise<{ id: string; ownerKey: string }> {
  const pool = await database();
  const link = { id: newId(), ownerKey: newId() };
  await pool.query('INSERT INTO client_links (id, owner_key, request, questions) VALUES ($1, $2, $3, $4)', [link.id, link.ownerKey, request, JSON.stringify(questions)]);
  await pool.query(`DELETE FROM client_links WHERE NOT (${IS_ACTIVE})`);
  return link;
}

/** Everything the client's page needs. */
export async function readLink(id: string): Promise<{ request: string; questions: ClientQuestion[]; answers: ClientAnswers } | null> {
  const { rows } = await (await database()).query<{ request: string; questions: ClientQuestion[]; answers: ClientAnswers }>(`SELECT request, questions, answers FROM client_links WHERE id = $1 AND ${IS_ACTIVE}`, [id]);
  return rows[0] ?? null;
}

/** What the freelancer's page asks for every two seconds, so it stays small. */
export async function readAnswers(id: string): Promise<{ answers: ClientAnswers; hasOpened: boolean } | null> {
  const { rows } = await (await database()).query<{ answers: ClientAnswers; has_opened: boolean }>(`SELECT answers, opened_at IS NOT NULL AS has_opened FROM client_links WHERE id = $1 AND ${IS_ACTIVE}`, [id]);
  return rows[0] ? { answers: rows[0].answers, hasOpened: rows[0].has_opened } : null;
}

export async function markOpened(id: string): Promise<boolean> {
  const { rowCount } = await (await database()).query(`UPDATE client_links SET opened_at = coalesce(opened_at, now()) WHERE id = $1 AND ${IS_ACTIVE}`, [id]);
  return rowCount === 1;
}

/** Adds one answer in a single step inside the database, so two quick taps can't overwrite each other. Only questions on the link can be answered. */
export async function saveAnswer(id: string, questionId: string, text: string): Promise<boolean> {
  const { rowCount } = await (await database()).query(
    `UPDATE client_links SET answers = answers || jsonb_build_object($2::text, jsonb_build_object('text', $3::text, 'at', $4::text)), opened_at = coalesce(opened_at, now())
     WHERE id = $1 AND ${IS_ACTIVE} AND questions @> jsonb_build_array(jsonb_build_object('id', $2::text))`,
    [id, questionId, text, new Date().toISOString()],
  );
  return rowCount === 1;
}

/** Only the page that made the link knows its owner key. The client can answer, but can't turn the link off. */
export async function deleteLink(id: string, ownerKey: string): Promise<boolean> {
  const { rowCount } = await (await database()).query('DELETE FROM client_links WHERE id = $1 AND owner_key = $2', [id, ownerKey]);
  return rowCount === 1;
}

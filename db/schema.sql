-- One row per saved brief. `request` is written once and never updated,
-- so the client's original words stay apart from every later answer and edit.
CREATE TABLE IF NOT EXISTS briefs (
  id          text PRIMARY KEY,
  request     text NOT NULL,
  review      jsonb NOT NULL,
  changes     jsonb NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS briefs_updated_at ON briefs (updated_at);

-- One row per link that a client answers on. `answers` holds, for each question, the text and when it arrived.
-- `owner_key` is known only to the page that made the link. A row is deleted after 30 days, or when the link is turned off.
CREATE TABLE IF NOT EXISTS client_links (
  id          text PRIMARY KEY,
  owner_key   text NOT NULL,
  request     text NOT NULL,
  questions   jsonb NOT NULL,
  answers     jsonb NOT NULL DEFAULT '{}',
  opened_at   timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS client_links_created_at ON client_links (created_at);

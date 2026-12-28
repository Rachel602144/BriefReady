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

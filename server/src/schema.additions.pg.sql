CREATE TABLE IF NOT EXISTS report_edits (
  id         SERIAL PRIMARY KEY,
  report_id  INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  editor_id  INTEGER NOT NULL REFERENCES users(id),
  editor_role TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  late_edit  INTEGER NOT NULL DEFAULT 0,
  diff_json  TEXT
);

CREATE TABLE IF NOT EXISTS report_comments (
  id          SERIAL PRIMARY KEY,
  report_id   INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  admin_id    INTEGER NOT NULL REFERENCES users(id),
  status      TEXT NOT NULL DEFAULT 'reviewed' CHECK (status IN ('reviewed','needs_revision','approved')),
  comment     TEXT DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_templates (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS team_summaries (
  id          SERIAL PRIMARY KEY,
  date        TEXT NOT NULL UNIQUE,
  summary_md  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pg_edits_report    ON report_edits(report_id);
CREATE INDEX IF NOT EXISTS idx_pg_comments_report ON report_comments(report_id);

-- Run once against the existing database (SQLite or Postgres) to add the new
-- feature tables. All statements are idempotent.

-- Edit history: every save of a report records who changed what and when.
-- late_edit = 1 if the update happened after midnight on the report's date.
CREATE TABLE IF NOT EXISTS report_edits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id  INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  editor_id  INTEGER NOT NULL REFERENCES users(id),
  editor_role TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  late_edit  INTEGER NOT NULL DEFAULT 0,
  diff_json  TEXT
);

-- Admin comments / review status on a report.
CREATE TABLE IF NOT EXISTS report_comments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id   INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  admin_id    INTEGER NOT NULL REFERENCES users(id),
  status      TEXT NOT NULL DEFAULT 'reviewed' CHECK (status IN ('reviewed','needs_revision','approved')),
  comment     TEXT DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Report templates (project heading shortcuts saved per employee or globally).
CREATE TABLE IF NOT EXISTS report_templates (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,  -- NULL = global (admin-defined)
  name       TEXT NOT NULL,       -- e.g. "ACE (AllCollegeEvent)"
  content    TEXT NOT NULL,       -- default text for the textarea
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Daily team summary snapshots generated at end of day.
CREATE TABLE IF NOT EXISTS team_summaries (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  date        TEXT NOT NULL UNIQUE,
  summary_md  TEXT NOT NULL,   -- rendered text/markdown
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_edits_report    ON report_edits(report_id);
CREATE INDEX IF NOT EXISTS idx_comments_report ON report_comments(report_id);
CREATE INDEX IF NOT EXISTS idx_templates_user  ON report_templates(user_id);
CREATE INDEX IF NOT EXISTS idx_summaries_date  ON team_summaries(date);

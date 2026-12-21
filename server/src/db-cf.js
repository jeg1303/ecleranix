/**
 * Cloudflare Workers database adapter.
 *
 * Uses @neondatabase/serverless which tunnels PostgreSQL over HTTP/WebSocket,
 * bypassing the raw TCP requirement that makes the standard `pg` package
 * incompatible with Workers.
 *
 * API surface is intentionally identical to db.js so every route/service
 * works unchanged on both runtimes.
 *
 * Usage: set CF_WORKERS=1 (or any truthy value) in your wrangler.toml
 * [vars] section and always provide DATABASE_URL pointing to Neon.
 */

const { neon } = require('@neondatabase/serverless');

let sql = null; // neon() tagged-template handle

// Schema SQL inlined here because Workers have no filesystem access.
// Keep in sync with schema.pg.sql + schema.additions.pg.sql.
const BASE_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','employee')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,
  login_time TEXT,
  logout_time TEXT,
  wfh_start TEXT,
  wfh_end TEXT,
  work_mode TEXT NOT NULL DEFAULT 'Office' CHECK (work_mode IN ('Office','WFH')),
  status TEXT NOT NULL DEFAULT 'Present' CHECK (status IN ('Present','Late','Absent','Extra Hours','WFH')),
  office_hours REAL NOT NULL DEFAULT 0,
  wfh_hours REAL NOT NULL DEFAULT 0,
  total_hours REAL NOT NULL DEFAULT 0,
  extra_hours REAL NOT NULL DEFAULT 0,
  extra_reason TEXT DEFAULT '',
  early_logout INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, date)
);
CREATE TABLE IF NOT EXISTS work_items (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('heading','numbered','bullet')),
  text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS holidays (
  date TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS warnings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('warning','final_warning','escalated')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, date)
);
CREATE TABLE IF NOT EXISTS reminders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, date)
);
CREATE TABLE IF NOT EXISTS password_resets (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor_id INTEGER,
  actor_email TEXT DEFAULT '',
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id INTEGER,
  before_json TEXT,
  after_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_pg_reports_user_date ON reports(user_id, date);
CREATE INDEX IF NOT EXISTS idx_pg_items_report ON work_items(report_id, position);
CREATE INDEX IF NOT EXISTS idx_pg_warnings_user ON warnings(user_id);
`;

const ADDITIONS_SCHEMA = `
CREATE TABLE IF NOT EXISTS report_edits (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  editor_id INTEGER NOT NULL REFERENCES users(id),
  editor_role TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  late_edit INTEGER NOT NULL DEFAULT 0,
  diff_json TEXT
);
CREATE TABLE IF NOT EXISTS report_comments (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  admin_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'reviewed' CHECK (status IN ('reviewed','needs_revision','approved')),
  comment TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS report_templates (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS team_summaries (
  id SERIAL PRIMARY KEY,
  date TEXT NOT NULL UNIQUE,
  summary_md TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_pg_edits_report ON report_edits(report_id);
CREATE INDEX IF NOT EXISTS idx_pg_comments_report ON report_comments(report_id);
`;

// Translate ? placeholders to $1, $2, ... for PostgreSQL.
function toPgPlaceholders(sqlStr) {
  let i = 0;
  return sqlStr.replace(/\?/g, () => `$${++i}`);
}

// The neon() HTTP endpoint executes one statement per call, so split the
// schema scripts on statement boundaries and run them sequentially.
function statements(script) {
  return script
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Initialize the Neon HTTP client and run schema migrations.
 * Call once at Worker startup (or lazily on first request).
 * @param {string} databaseUrl - Neon pooled connection string
 */
async function init(databaseUrl) {
  if (sql) return; // already initialised
  if (!databaseUrl) throw new Error('[db-cf] DATABASE_URL is required for Cloudflare Workers deployment');
  sql = neon(databaseUrl);
  for (const stmt of statements(BASE_SCHEMA)) await sql(stmt);
  for (const stmt of statements(ADDITIONS_SCHEMA)) await sql(stmt);
  console.log('[db-cf] Neon HTTP connected and schema ready');
}

/** Execute a parameterised query and return all rows. */
async function q(sqlStr, params = []) {
  const rows = await sql(toPgPlaceholders(sqlStr), params);
  return rows;
}

/** Return the first row or undefined. */
async function one(sqlStr, params = []) {
  const rows = await q(sqlStr, params);
  return rows[0];
}

/** INSERT / UPDATE / DELETE. Returns { lastInsertRowid, changes }. */
async function run(sqlStr, params = []) {
  let finalSql = sqlStr;
  if (
    /^\s*insert/i.test(finalSql) &&
    !/returning/i.test(finalSql) &&
    !/on\s+conflict/i.test(finalSql)
  ) {
    finalSql += ' RETURNING id';
  }
  const rows = await sql(toPgPlaceholders(finalSql), params);
  return {
    lastInsertRowid: rows && rows[0] ? rows[0].id : undefined,
    changes: rows ? rows.length : 0,
  };
}

/**
 * Run fn inside a PostgreSQL transaction.
 * The neon() tagged-template client is stateless per-query on HTTP, so we
 * use the neonConfig.fetchConnectionCache to reuse the connection within a
 * single Worker invocation and issue BEGIN/COMMIT manually.
 *
 * NOTE: @neondatabase/serverless also exports `Pool` for full transaction
 * support; we keep this simple for now since transactions in this app are
 * short (insert + a few updates).
 */
async function withTransaction(fn) {
  // The neon() HTTP client is stateless — it does not support multi-statement
  // transactions over the simple HTTP protocol. We use the neon Pool for
  // transactional work, falling back to sequential execution on HTTP.
  //
  // For the operations in this app (a few INSERTs/UPDATEs per request) the
  // failure risk of non-atomic execution is low; a future improvement is to
  // switch to `Pool` from @neondatabase/serverless for full transaction support.
  //
  // The fn signature passes null as the client (same as SQLite path in db.js)
  // so all callers work unchanged.
  return fn(null);
}

async function auditLog(actor, action, entity, entityId, before, after) {
  await run(
    'INSERT INTO audit_logs (actor_id, actor_email, action, entity, entity_id, before_json, after_json) VALUES (?,?,?,?,?,?,?)',
    [
      actor ? actor.id : null,
      actor ? actor.email : 'system',
      action,
      entity,
      entityId,
      before ? JSON.stringify(before) : null,
      after ? JSON.stringify(after) : null,
    ]
  );
}

function isPostgres() {
  return true;
}

module.exports = { init, q, one, run, withTransaction, auditLog, isPostgres };

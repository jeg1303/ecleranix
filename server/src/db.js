/**
 * Multi-runtime database layer.
 *
 * Runtime selection happens PER CALL, not at module load:
 * - Cloudflare Workers (CF_WORKERS=1, mirrored onto process.env by
 *   workers/index.js inside its handlers): delegates to db-cf.js, which talks
 *   to Neon PostgreSQL over HTTP fetch (@neondatabase/serverless) because raw
 *   TCP sockets are unavailable in Workers. Call-time resolution is required
 *   because Workers env bindings exist only inside fetch()/scheduled().
 * - Node + DATABASE_URL: PostgreSQL via the standard `pg` Pool (Vercel,
 *   standalone, any Node host).
 * - Node without DATABASE_URL: SQLite via better-sqlite3 (local dev).
 *
 * SQL is written once with `?` placeholders and CURRENT_TIMESTAMP timestamps;
 * adapters convert placeholders to $n for Postgres and append RETURNING id
 * for inserts, so routes/services work unchanged on every engine.
 */
const fs = require('fs');
const path = require('path');
const config = require('./config');

// Call-time Cloudflare adapter lookup. The require uses a literal relative
// path so esbuild bundles db-cf.js into the Worker.
function cfAdapter() {
  return process.env.CF_WORKERS ? require('./db-cf') : null;
}

let pool = null;
let sqlite = null;

// Deferred native module loader. Keeping the module name in a variable stops
// esbuild (wrangler's bundler) from statically resolving better-sqlite3 — a
// native C++ addon that cannot run or bundle for Cloudflare Workers or inside
// Netlify's bundled functions. The call is only ever reached on local Node
// runs where CF_WORKERS is unset and DATABASE_URL is absent.
function reqNative(name) {
  return require(name);
}

function toPgPlaceholders(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

async function init() {
  const adapter = cfAdapter();
  if (adapter) return adapter.init(config.databaseUrl);
  if (config.databaseUrl) {
    // Static require so bundlers (Netlify functions esbuild) include pg —
    // it is pure JS and safe to ship into every runtime; the Workers entry
    // simply never reaches this branch.
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: config.databaseUrl,
      ssl: config.pgSsl,
      max: config.pgPoolMax,
    });
    await pool.query('SELECT 1');
    await pool.query(fs.readFileSync(path.join(__dirname, 'schema.pg.sql'), 'utf8'));
    await pool.query(fs.readFileSync(path.join(__dirname, 'schema.additions.pg.sql'), 'utf8'));
    console.log(`[db] PostgreSQL connected (${config.databaseUrl.replace(/:[^:@/]+@/, ':****@')})`);
  } else {
    const Database = reqNative('better-sqlite3');
    const dbPath = path.isAbsolute(config.dbFile) ? config.dbFile : path.resolve(__dirname, '..', config.dbFile);
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    sqlite = new Database(dbPath);
    sqlite.pragma('journal_mode = WAL');
    sqlite.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    sqlite.exec(fs.readFileSync(path.join(__dirname, 'schema.additions.sql'), 'utf8'));
    console.log(`[db] SQLite ready at ${dbPath}`);
  }
}

/** Rows array for both engines. */
async function q(sql, params = [], client) {
  const adapter = cfAdapter();
  if (adapter) return adapter.q(sql, params);
  if (pool) {
    const res = await (client || pool).query(toPgPlaceholders(sql), params);
    return res.rows;
  }
  return sqlite.prepare(sql).all(params);
}

/** First row or undefined, mirroring SQLite's .get(). */
async function one(sql, params = [], client) {
  const adapter = cfAdapter();
  if (adapter) return adapter.one(sql, params);
  const rows = await q(sql, params, client);
  return rows[0];
}

/** INSERT/UPDATE/DELETE. Returns { lastInsertRowid, changes }. */
async function run(sql, params = [], client) {
  const adapter = cfAdapter();
  if (adapter) return adapter.run(sql, params);
  if (pool) {
    let finalSql = sql;
    if (/^\s*insert/i.test(finalSql) && !/returning/i.test(finalSql) && !/on\s+conflict/i.test(finalSql)) {
      finalSql += ' RETURNING id';
    }
    const res = await (client || pool).query(toPgPlaceholders(finalSql), params);
    return {
      lastInsertRowid: res.rows && res.rows[0] ? res.rows[0].id : undefined,
      changes: res.rowCount,
    };
  }
  return sqlite.prepare(sql).run(params);
}

/** Runs fn inside a transaction; statements pass the shared client. */
async function withTransaction(fn) {
  const adapter = cfAdapter();
  if (adapter) return adapter.withTransaction(fn);
  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const out = await fn(client);
      await client.query('COMMIT');
      return out;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
  sqlite.exec('BEGIN');
  try {
    const out = await fn(null);
    sqlite.exec('COMMIT');
    return out;
  } catch (e) {
    sqlite.exec('ROLLBACK');
    throw e;
  }
}

async function auditLog(actor, action, entity, entityId, before, after) {
  const adapter = cfAdapter();
  if (adapter) return adapter.auditLog(actor, action, entity, entityId, before, after);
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
  const adapter = cfAdapter();
  if (adapter) return adapter.isPostgres();
  return !!pool;
}

module.exports = { init, q, one, run, withTransaction, auditLog, isPostgres };

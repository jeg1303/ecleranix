/**
 * Dual-dialect database layer.
 * - Local/dev default: SQLite (better-sqlite3) at DB_FILE.
 * - Production/Neon: PostgreSQL (node-postgres) when DATABASE_URL is set
 *   (e.g. postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require).
 * SQL is written once with `?` placeholders and CURRENT_TIMESTAMP timestamps;
 * the adapter converts placeholders to $n for Postgres and appends RETURNING id
 * for inserts, so routes/services work unchanged on both engines.
 */
const fs = require('fs');
const path = require('path');
const config = require('./config');

let pool = null;
let sqlite = null;

function toPgPlaceholders(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

async function init() {
  if (config.databaseUrl) {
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
    const Database = require('better-sqlite3');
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
  if (pool) {
    const res = await (client || pool).query(toPgPlaceholders(sql), params);
    return res.rows;
  }
  return sqlite.prepare(sql).all(params);
}

/** First row or undefined, mirroring SQLite's .get(). */
async function one(sql, params = [], client) {
  const rows = await q(sql, params, client);
  return rows[0];
}

/** INSERT/UPDATE/DELETE. Returns { lastInsertRowid, changes }. */
async function run(sql, params = [], client) {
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
  return !!pool;
}

module.exports = { init, q, one, run, withTransaction, auditLog, isPostgres };

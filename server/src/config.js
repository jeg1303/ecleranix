// Load .env when running locally; silently skip when the file doesn't exist
// (Vercel injects env vars directly) or when there is no usable filesystem
// (Cloudflare Workers). dotenv failures must never break module load there.
try {
  const path = require('path');
  require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
  require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
} catch {
  /* no filesystem / no .env — rely on injected env vars */
}

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

// All values are exposed as getters so they are read at USE time, not at
// module-load time. This matters on Cloudflare Workers, where environment
// bindings are mirrored onto process.env only when a fetch()/scheduled()
// handler starts (see workers/index.js applyEnvBindings) — after every module
// has already been evaluated. Freezing values at load time would pin
// JWT_SECRET/DATABASE_URL to their dev defaults on that platform.
module.exports = {
  get port() { return num(process.env.PORT, 4000); },
  get jwtSecret() { return process.env.JWT_SECRET || 'dev-secret-change-me'; },
  get jwtExpiresIn() { return process.env.JWT_EXPIRES_IN || '12h'; },
  // Set DATABASE_URL to a Postgres connection string (Neon pooled URL) to run
  // on Postgres; leave unset for the local SQLite file.
  get databaseUrl() { return process.env.DATABASE_URL || ''; },
  get dbFile() { return process.env.DB_FILE || './data/portal.db'; },
  get pgSsl() {
    const databaseUrl = process.env.DATABASE_URL || '';
    return process.env.PGSSL_DISABLE
      ? false
      : databaseUrl && !/localhost|127\.0\.0\.1/.test(databaseUrl)
        ? { rejectUnauthorized: false }
        : false;
  },
  get pgPoolMax() { return num(process.env.PGPOOL_MAX, 8); },
  get standardHours() { return num(process.env.STANDARD_HOURS, 8); },
  get lateAfter() { return process.env.LATE_LOGIN_AFTER || '09:30'; },
  get earlyBefore() { return process.env.EARLY_LOGOUT_BEFORE || '18:00'; },
  get engineCron() { return process.env.ENGINE_CRON || '0 2 * * *'; },
  get reminderCron() { return process.env.REMINDER_CRON || '30 17 * * *'; },
  get engineLookbackDays() { return num(process.env.ENGINE_LOOKBACK_DAYS, 60); },
};

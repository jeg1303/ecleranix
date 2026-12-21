// Load .env when running locally; silently skip if the file doesn't exist (Vercel injects env vars directly).
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

const databaseUrl = process.env.DATABASE_URL || '';

module.exports = {
  port: num(process.env.PORT, 4000),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  // Set DATABASE_URL to a Postgres connection string (Neon pooled URL) to run
  // on Postgres; leave unset for the local SQLite file.
  databaseUrl,
  dbFile: process.env.DB_FILE || './data/portal.db',
  pgSsl: process.env.PGSSL_DISABLE
    ? false
    : databaseUrl && !/localhost|127\.0\.0\.1/.test(databaseUrl)
      ? { rejectUnauthorized: false }
      : false,
  pgPoolMax: num(process.env.PGPOOL_MAX, 8),
  standardHours: num(process.env.STANDARD_HOURS, 8),
  lateAfter: process.env.LATE_LOGIN_AFTER || '09:30',
  earlyBefore: process.env.EARLY_LOGOUT_BEFORE || '18:00',
  engineCron: process.env.ENGINE_CRON || '0 2 * * *',
  reminderCron: process.env.REMINDER_CRON || '30 17 * * *',
  engineLookbackDays: num(process.env.ENGINE_LOOKBACK_DAYS, 60),
};

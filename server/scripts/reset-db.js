/**
 * Resets the target database to a completely empty state (deletes all rows,
 * preserves table structure). Works for both SQLite and Neon Postgres.
 *
 * Usage:
 *   node scripts/reset-db.js            # uses DB_FILE (SQLite)
 *   node scripts/reset-db.js            # or DATABASE_URL (Neon) if set in .env
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { init, run } = require('../src/db');

const TABLES = [
  'work_items',
  'report_edits',
  'report_comments',
  'team_summaries',
  'report_templates',
  'audit_logs',
  'reminders',
  'warnings',
  'password_resets',
  'reports',
  'holidays',
  'settings',
  'users',
];

async function main() {
  await init();
  for (const t of TABLES) {
    await run(`DELETE FROM ${t}`);
    console.log(`  cleared ${t}`);
  }
  console.log('Database reset to empty. Run the app to complete first-run setup.');
  process.exit(0);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

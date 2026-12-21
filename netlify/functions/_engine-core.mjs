/**
 * Shared engine runner for Netlify Scheduled Functions. Underscore-prefixed
 * files are not deployed as functions; they exist as import surface.
 *
 * node-cron cannot run inside Netlify Functions (no persistent process), so
 * the nightly absence engine and the end-of-day reminder sweep are executed
 * by engine.mjs (02:00 UTC) and engine-reminder.mjs (17:30 UTC) instead —
 * the same runEngine() that node-cron runs locally and Cloudflare Cron
 * Triggers run on Workers.
 */

import dbModule from '../../server/src/db.js';
import engineModule from '../../server/src/services/engine.js';

export async function runEngineCore() {
  // Idempotent: creates the schema when absent, then runs the rules engine.
  await dbModule.init();
  return engineModule.runEngine();
}

export function logEngineResult(label, result) {
  console.log(`[netlify cron:${label}]`, JSON.stringify(result ?? null));
}

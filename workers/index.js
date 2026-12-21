/**
 * Cloudflare Workers entry point (ES module).
 *
 *   export default { fetch, scheduled }
 *
 * The ES-module shape is required for `nodejs_compat`: with a CommonJS
 * entry wrangler assumes Service Worker format and rejects external imports
 * of node built-ins.
 *
 * IMPORTANT — use STATIC imports only:
 *   - esbuild bundles everything reachable through static import/require
 *     graph. Loading server code via createRequire() would keep Express and
 *     the routes OUT of the Worker bundle (23 KiB symptom) and crash at
 *     runtime.
 *   - createRequire(import.meta.url) specifically is invalid in workerd:
 *     import.meta.url is not a real file URL, and validation fails with
 *     "The argument 'path' ... Received 'undefined'" (API error 10021).
 *
 * The server tree is CommonJS; static ESM imports of CJS modules are bundled
 * and interop-resolved by esbuild (default export === module.exports).
 *
 * RUNTIME SELECTION
 * ──────────────────
 * Module-load time is too early to read Workers env bindings — they are only
 * mirrored onto process.env inside fetch()/scheduled() below. Therefore:
 *   - db.js picks the Neon-over-HTTPS adapter lazily, per database call,
 *     reading process.env.CF_WORKERS at call time;
 *   - config.js exposes every environment-derived value as a getter, so
 *     JWT_SECRET / DATABASE_URL read AFTER applyEnvBindings are honoured.
 * Native addons (better-sqlite3, pg-over-TCP) are only ever required through
 * a dynamic variable name inside Node-only branches, so they never enter
 * the Worker bundle.
 *
 * CRON
 * ─────
 * node-cron cannot run in Workers (no persistent process). The nightly engine
 * and reminder sweep are instead invoked by Cloudflare Cron Triggers declared
 * in wrangler.toml, which call the `scheduled` handler below.
 */

// Static imports so esbuild bundles the full server graph into this Worker.
import { createServerAdapter } from '@whatwg-node/server';
import serverBundle from '../server/src/index.js';
import dbModule from '../server/src/db.js';
import engineModule from '../server/src/services/engine.js';

// ─── Polyfill process.env from Workers env bindings ──────────────────────────
// The Workers runtime has no process.env; each binding is a property of the
// `env` object passed to fetch()/scheduled(). Mirror string bindings onto
// process.env so the existing config.js code reads them unchanged.
function applyEnvBindings(env) {
  if (typeof process === 'undefined') globalThis.process = { env: {} };
  if (!process.env) process.env = {};
  for (const [k, v] of Object.entries(env || {})) {
    if (typeof v === 'string') process.env[k] = v;
  }
  // Signal to db.js that every query must use the Neon HTTP adapter.
  process.env.CF_WORKERS = '1';
}

// ─── Lazy app bootstrap ───────────────────────────────────────────────────────
let appFetch = null;   // fetch-compatible handler wrapping the Express app
let initPromise = null;

async function getApp(env) {
  if (appFetch) return appFetch;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    applyEnvBindings(env);

    // Build the shared Express app (also initialises the db layer). Reading
    // CF_WORKERS/DATABASE_URL here is safe: both db.js and config.js resolve
    // them lazily at call time, not at module-load time.
    const app = await serverBundle.createApp();

    // Wrap Express in a WHATWG fetch-compatible adapter.
    appFetch = createServerAdapter(app);
    return appFetch;
  })();

  return initPromise;
}

// ─── Workers module exports ───────────────────────────────────────────────────
export default {
  /**
   * Handle every HTTP request routed to this Worker (all /api/* paths, per
   * run_worker_first in wrangler.toml).
   */
  async fetch(request, env, ctx) {
    try {
      const handler = await getApp(env);
      return handler(request, env, ctx);
    } catch (err) {
      console.error('[workers fetch]', err);
      return new Response(
        JSON.stringify({ error: 'Worker failed to initialise', detail: err?.message }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }
  },

  /**
   * Cloudflare Cron Triggers (schedules declared in wrangler.toml):
   *   "0 2 * * *"   → nightly engine (mark absences + warning ladder)
   *   "30 17 * * *" → reminder sweep (record missing-report reminders)
   */
  async scheduled(event, env, ctx) {
    applyEnvBindings(env);
    try {
      await dbModule.init(); // no-op when already initialised within this isolate
      console.log(`[cron] Triggered by schedule: ${event.cron}`);
      const result = await engineModule.runEngine();
      console.log('[cron] Engine finished:', JSON.stringify(result));
    } catch (err) {
      console.error('[cron] Engine failed:', err?.message || err);
    }
  },
};

/**
 * Cloudflare Workers entry point (ES module).
 *
 * Exports the module Worker interface wrangler expects:
 *   export default { fetch, scheduled }
 *
 * The ES-module shape is required for `nodejs_compat`: with a CommonJS
 * entry wrangler assumes Service Worker format and rejects external imports
 * of node built-ins (fs, crypto, node:stream, ...).
 *
 * HOW IT WORKS
 * ─────────────
 * Cloudflare Workers use a fetch(request, env, ctx) handler instead of
 * Node.js-style (req, res). @whatwg-node/server's createServerAdapter wraps
 * the very same Express app built by server/src/index.js createApp(), so
 * every route, guard and exporter behaves identically to the Vercel deploy.
 *
 * The server tree is CommonJS, so it is loaded through createRequire()
 * (provided by the node:module shim under nodejs_compat) and esbuild still
 * bundles those modules into this Worker.
 *
 * The DB layer picks the Neon-over-HTTPS adapter because this entry sets
 * CF_WORKERS=1 in process.env BEFORE any server module is loaded; db.js
 * reads that flag at module-load time and delegates to db-cf.js. Native
 * addons (better-sqlite3, pg-over-TCP) are only ever required dynamically
 * inside Node-only branches, so they never enter the Worker bundle.
 *
 * CRON
 * ─────
 * node-cron cannot run in Workers (no persistent process). The nightly
 * engine and reminder sweep are instead invoked by Cloudflare Cron Triggers
 * declared in wrangler.toml, which call the `scheduled` handler below.
 */

import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);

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

    // Build the shared Express app (also initialises the db layer).
    const server = req('../server/src/index.js');
    const app = await server.createApp();

    // Wrap Express in a WHATWG fetch-compatible adapter.
    const { createServerAdapter } = req('@whatwg-node/server');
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
      const { init } = req('../server/src/db.js');
      await init(); // no-op when already initialised within this isolate
      const { runEngine } = req('../server/src/services/engine.js');
      console.log(`[cron] Triggered by schedule: ${event.cron}`);
      const result = await runEngine();
      console.log('[cron] Engine finished:', JSON.stringify(result));
    } catch (err) {
      console.error('[cron] Engine failed:', err?.message || err);
    }
  },
};

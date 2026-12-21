/**
 * Netlify Functions v2 entry for the Express backend (full-stack Netlify).
 *
 *   invoked as: /.netlify/functions/api/*   (redirected from /api/*)
 *   handler:    export default async (request, context) => Response
 *
 * The same server/src/index.js createApp() factory that powers standalone
 * Node, Vercel serverless and the Cloudflare Worker is wrapped with
 * @whatwg-node/server's createServerAdapter — the identical bridging trick
 * the Workers entry uses — so no route, guard or exporter changes.
 *
 * Environment (Netlify UI → Site settings → Environment variables):
 *   DATABASE_URL  Neon pooled PostgreSQL connection string (required)
 *   JWT_SECRET    production secret (required)
 *   CLIENT_URL    comma-separated allowed origins (optional, CORS)
 *
 * Cron is NOT handled here: see engine.mjs / engine-reminder.mjs, which use
 * Netlify Scheduled Functions (node-cron cannot run in a function runtime).
 */

import { createServerAdapter } from '@whatwg-node/server';
import serverBundle from '../../server/src/index.js';
import { toApiPath, cloneRequest } from './_shared.mjs';

let handler = null;
let initPromise = null;

async function getHandler() {
  if (handler) return handler;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const app = await serverBundle.createApp();
    handler = createServerAdapter(app);
    return handler;
  })();
  return initPromise;
}

export default async function apiHandler(request) {
  try {
    const h = await getHandler();
    const rewritten = await cloneRequest(request, toApiPath(request));
    return h(rewritten, undefined, undefined);
  } catch (err) {
    console.error('[netlify api]', err);
    return new Response(
      JSON.stringify({ error: 'Function failed to initialise', detail: err?.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

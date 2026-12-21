/**
 * Shared helpers for the Netlify function entries. Files starting with an
 * underscore are excluded from function detection by the Netlify builder,
 * so this module is pure import surface for api.mjs / engine*.mjs.
 *
 * Netlify Functions run on AWS Lambda with a full Node.js runtime (TCP and
 * filesystem available), so the server uses its normal code paths: pg Pool
 * over TCP for Neon PostgreSQL, pdfkit for PDF exports. Only better-sqlite3
 * stays out (it is local-dev-only anyway and never bundles).
 */

/**
 * Rewrites the function invocation URL back onto the paths Express expects.
 *
 * A browser calls /api/auth/login. Netlify's redirect sends it to
 * /.netlify/functions/api/auth/login, which is the URL this function
 * receives. Express mounts its routers under /api/*, so the prefix must be
 * mapped back before the request reaches the adapter — otherwise every route
 * 404s inside a perfectly healthy app.
 */
export function toApiPath(request) {
  const url = new URL(request.url);
  const PREFIX = '/.netlify/functions/api';
  if (url.pathname === PREFIX || url.pathname.startsWith(`${PREFIX}/`)) {
    url.pathname = `/api${url.pathname.slice(PREFIX.length)}`;
  }
  return url.toString();
}

/** Clones the request onto a new URL, buffering the body safely. */
export async function cloneRequest(request, targetUrl) {
  const body = ['GET', 'HEAD'].includes(request.method)
    ? undefined
    : await request.arrayBuffer();
  return new Request(targetUrl, {
    method: request.method,
    headers: request.headers,
    body,
    redirect: request.redirect,
  });
}

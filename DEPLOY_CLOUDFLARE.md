# Deploying eclearnix to Cloudflare (and keeping Vercel working)

This app deploys to **both** platforms from the same repository:

| Platform | Entry point | Database | Cron |
|---|---|---|---|
| **Vercel** | `api/index.js` (serverless wrapper) | Neon PostgreSQL via `pg` (TCP) | Vercel Cron or manual engine run |
| **Cloudflare Workers** | `workers/index.js` (`fetch` + `scheduled`) | Neon PostgreSQL via `@neondatabase/serverless` (HTTPS) | Cloudflare Cron Triggers |

Both run the **same Express app** (`server/src/index.js → createApp()`), the
same routes, rules engine and exporters. The only per-runtime differences are
the database transport and the cron mechanism, both selected behind a single
flag (`CF_WORKERS`) that the Workers entry sets before any server module loads.

Why the differences exist:

- Cloudflare Workers have no raw TCP sockets, so the standard `pg` pool cannot
  connect; Neon's serverless driver sends SQL over HTTPS instead (`db-cf.js`).
- Workers have no filesystem, so schema DDL is inlined in `db-cf.js` rather
  than read from `server/src/schema*.sql`.
- Workers are stateless, so `node-cron` cannot run; the nightly engine and
  reminder sweep are executed by Cron Triggers that call the Worker's
  `scheduled` handler.
- `better-sqlite3` is a native C++ addon that cannot run on Workers; the
  Cloudflare path always uses `DATABASE_URL`. The Node code paths are untouched.
- If `pdfkit` cannot initialise inside a Worker (it reads font data from disk),
  the PDF exporter falls back to a dependency-free PDF writer built into
  `server/src/services/exporters/pdf.js`, so PDF downloads keep working.

---

## Prerequisites

- Node 18+
- A [Cloudflare account](https://dash.cloudflare.com) (free tier works)
- A [Neon](https://neon.tech) PostgreSQL project (free tier works)

---

## Step 1 — Create the Neon database

1. Sign in to Neon and create a project.
2. Open **Connection Details** and copy the **pooled** connection string. It
   looks like:
   ```
   postgresql://user:password@ep-xxxx-pooler.aws-region.neon.tech/neondb?sslmode=require
   ```
   The `-pooler` host matters: the HTTPS driver rides Neon's pooler.

The schema is created automatically on first boot (idempotent `CREATE TABLE IF
NOT EXISTS` statements run at Worker startup).

## Step 2 — Put secrets in Cloudflare

From the repository root:

```powershell
npx wrangler login           # opens a browser to authorise wrangler

npx wrangler secret put DATABASE_URL
# paste the Neon pooled connection string, then Enter

npx wrangler secret put JWT_SECRET
# paste a random secret of 32+ characters (same value as your Vercel deploy
# if you want tokens interchangeable — otherwise any strong secret)
```

Also edit `wrangler.toml` → `[vars] CLIENT_URL` to the URL your Worker will
get (`https://eclearnix.<your-subdomain>.workers.dev` or your custom domain).
This value only drives CORS.

## Step 3 — Build and deploy

One command builds the client, installs dependencies and deploys:

```powershell
npm run deploy:cf
```

What it does:

1. `cd server && npm install` — installs API dependencies (including the two
   Cloudflare-only packages).
2. `cd client && npm install && npm run build` — produces `client/dist`.
3. `cd workers && npm install` — installs the Workers entry's dependencies
   (`@neondatabase/serverless`, `@whatwg-node/server`).
4. `npx wrangler deploy` — uploads:
   - the Worker (`workers/index.js`) bundled by wrangler's esbuild,
   - every file in `client/dist` as static assets.

`wrangler.toml` wires the routing:

```toml
[assets]
directory = "./client/dist"
not_found_handling = "single-page-application"   # SPA deep links work
run_worker_first = ["/api/*"]                    # only /api hits the Worker
```

So one deployment serves the whole portal: static React from Cloudflare's edge
and `/api/*` handled by the Express backend inside the Worker.

## Optional: separate preview deployment

The single-Worker setup intentionally has no second environment. If you ever
need an isolated preview Worker, duplicate `wrangler.toml` as
`wrangler.preview.toml` (new `name`, same assets/cron/vars), then:

```powershell
npx wrangler deploy -c wrangler.preview.toml
```

Remember to set `DATABASE_URL`/`JWT_SECRET` secrets on that Worker name too.

## Deploying from the Cloudflare dashboard (Workers Builds)

You can let Cloudflare build and deploy on every push instead of running
wrangler yourself. In the dashboard, open **Workers & Pages → elearnix →
Settings → Builds → Configure builds** (or create the Worker via
*Deploy from repository*) and use:

| Setting | Value |
|---|---|
| Repository | `jeg1303/ecleranix` (branch `main`) |
| Root directory | `/` |
| Build command | `npm run build:cf` |
| Deploy command | `npx wrangler deploy` |

Why `npm run build:cf` and not `npm run build`: the CI container starts with
no `node_modules` for `server/`, `client/` or `workers/`. `build:cf` installs
all three and then builds `client/dist` — the static assets wrangler uploads —
while also giving the bundler the Express/exporter dependencies it needs to
bundle `workers/index.js`. The plain `build` script assumes an already
installed workspace and dies at `cd client && npm run build`.

Secrets are not baked by CI: after the first successful build, set them once
from your machine:

```powershell
npx wrangler secret put DATABASE_URL
npx wrangler secret put JWT_SECRET
```

Subsequent CI deploys keep the secrets attached to the Worker name.


## Step 4 — Verify

1. Open the printed `https://eclearnix.<your-subdomain>.workers.dev` URL.
2. You should land on the first-run **Setup** page — create the admin account.
3. Check the backend health endpoint:
   ```
   https://<your-worker-url>/api/health
   ```
   It must return `{"ok":true,"database":"postgres","runtime":"cloudflare-workers"}`.
4. Add an employee, submit today's report from an employee login, then try an
   export (PDF/Word/Excel/CSV) from the admin console.

## Step 5 — Cron jobs

`wrangler.toml` registers two Cron Triggers:

- `0 2 * * *` — nightly engine (absences + warning ladder)
- `30 17 * * *` — reminder sweep

Both call the Worker's `scheduled` handler, which runs the same `runEngine()`
that `node-cron` runs locally. To watch them execute:

```powershell
npx wrangler tail
```

Schedules are UTC. Change them in `wrangler.toml` `[triggers]` and redeploy.
You can also trigger the engine on demand from **Admin Dashboard → Run engine**.

---

## Admin password recovery on Cloudflare

Recovery codes are printed to the server console. On Cloudflare, read them
from live logs:

```powershell
npx wrangler tail
```

…or from the dashboard: **Workers & Pages → elearnix → Logs**. Request a code
in the admin login page ("Recover admin access"), watch for the
`[admin-recovery] Recovery code ...` line, then complete the reset in the UI.

---

## Local development (unchanged)

```powershell
npm run install:all   # server + client + workers dependencies
cd server ; npm start # SQLite backend on :4000
cd client ; npm run dev
```

Never set `CF_WORKERS` locally — it would route queries to the HTTPS Neon
adapter. It is injected only by `workers/index.js`.

## Tests (unchanged)

```powershell
npm test    # runs server node:test suites; CF flag unset → Node paths
```

## Optional: custom domain

1. Add your domain to Cloudflare (free plan is fine).
2. Dashboard → Workers & Pages → `eclearnix` → **Settings → Domains & Routes**
   → **Add → Custom domain**.
3. Update `wrangler.toml` `[vars] CLIENT_URL` to `https://yourdomain.com` and
   redeploy so CORS matches.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `/api/health` returns 500 with "Worker failed to initialise" | `DATABASE_URL` secret missing or not a Neon pooled URL — re-run `wrangler secret put DATABASE_URL` |
| Build/deploy logs `Could not resolve "docx" / "xlsx" / "@whatwg-node/server"` | wrangler bundles from the repo root; the runtime dependencies the Worker touches are hoisted into the root `package.json` so CI's root-level install (`bun install`/`npm install`) materialises them for esbuild. If you add a server dependency that Worker code imports, add it to the root `package.json` too — except native addons (`better-sqlite3`, `pg`), which must stay dynamic-only (`reqNative`) and therefore never root-declared |
| Deploy fails with `Unexpected external import of "crypto", "fs", ...` and `Your worker has no default export` | The entry point must be an ES module: `workers/index.js` uses `export default { fetch, scheduled }`. Do not convert the entry back to `module.exports` — wrangler then assumes Service Worker format and forbids node built-in imports |
| Deploy fails with API error 10021: `createRequire ... Received 'undefined'` | `createRequire(import.meta.url)` is invalid in workerd — `import.meta.url` is not a real file URL there. The entry now uses **static ESM imports** (`import serverBundle from '../server/src/index.js'` etc.) instead. Never load server code through `createRequire`/dynamic `require` in the Workers entry: esbuild only bundles the static import graph, so a `createRequire`-based entry silently produces a tiny Worker (tens of KiB) that ships without Express/routes and fails at runtime. A healthy bundle is multi-megabyte (~6.5 MiB here) |
| Env secrets (`JWT_SECRET`, `DATABASE_URL`) ignored on Workers | Workers env bindings reach code only inside `fetch()`/`scheduled()`, after modules load. `server/src/config.js` therefore exposes every value as a live getter and `db.js` selects its adapter per call — both read `process.env` at use time, after `workers/index.js` mirrors the bindings. Keep that pattern when extending either file |
| Deploy warns about multiple environments / deploys the wrong Worker name | `wrangler.toml` defines exactly one top-level environment; don't re-add `[env.preview]` sections without also targeting them explicitly on every deploy |
| PDF download fails | Should not happen (dependency-free fallback writer); if it does, use Word/Excel/CSV and report the traceback |
| Login works then instantly logs out | `JWT_SECRET` changed between deploys, or `CLIENT_URL` in `[vars]` does not match the origin you browse from |
| Cron never fires | Confirm `[triggers] crons` exist in `wrangler.toml` and that you redeployed after editing them |

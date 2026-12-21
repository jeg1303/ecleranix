# Deploying eclearnix to Netlify (frontend + backend)

Netlify runs the **whole app** here, not just static files:

| Piece | Where it runs |
|---|---|
| React SPA | Static assets from `client/dist` (publish directory) |
| Express API | Netlify Function `netlify/functions/api.mjs`, reached via `/api/*` |
| Nightly engine | Scheduled Function `engine.mjs` (02:00 UTC) |
| Reminder sweep | Scheduled Function `engine-reminder.mjs` (17:30 UTC) |
| Database | Neon PostgreSQL over TCP (`pg`) inside the Function runtime |

Why this works without rewriting the server: Netlify Functions execute on
AWS Lambda with a complete Node.js runtime — TCP sockets and the filesystem
are available — so `server/src/db.js` uses its normal PostgreSQL branch and
pdfkit renders PDFs as usual. The same `createApp()` factory behind
standalone Node, Vercel and Cloudflare is wrapped with
`@whatwg-node/server`'s fetch adapter (the same bridge the Workers entry
uses), and `api.mjs` maps the function URL prefix back onto `/api/*` so
every existing route, role guard and exporter is untouched. `better-sqlite3`
is local-dev-only and never bundles (dynamic require), matching every other
platform. `node-cron` cannot run in a function runtime, so the two scheduled
functions invoke the identical `runEngine()`.

---

## Steps

1. **Neon database** — create a project and copy the pooled connection
   string (host contains `-pooler`).
2. **Import the repo** at netlify.com (repo `jeg1303/ecleranix`, branch
   `main`). The committed `netlify.toml` supplies build command, publish
   directory (`client/dist`), functions directory and all routing — leave
   the UI build settings on their defaults.
3. **Environment variables** (Site configuration → Environment variables):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Neon pooled connection string |
   | `JWT_SECRET` | random 32+ characters |
   | `CLIENT_URL` (optional) | `https://<site>.netlify.app` — add the Vercel/Cloudflare URLs too, comma-separated, if you keep those frontends running against this backend |

4. **Deploy.** First request bootstraps the schema automatically (idempotent
   DDL runs at function cold start).

## Verify

- Open the site URL — first-run Setup page appears; create the admin.
- `https://<site>.netlify.app/api/health` must return
  `{"ok":true,"database":"postgres","runtime":"postgres"}`.
- Submit a report as an employee; export PDF/Word/Excel/CSV from the admin
  console (pdfkit works in the Lambda runtime).
- Cron: Functions logs show `[netlify cron:engine]` entries after 02:00 UTC.
  You can also run the engine on demand from Admin Dashboard.

## Admin password recovery on Netlify

Recovery codes print to the function logs: Netlify UI → Functions → `api`
→ Logs (or `npx netlify logs` locally). Request a code at the admin login
page, read the `[admin-recovery] Recovery code ...` line, finish the reset.

## Local parity unchanged

```powershell
cd server ; npm start     # SQLite on :4000
cd client ; npm run dev
```

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `/api/*` returns Netlify's "page not found" | Redirect config missing — ensure `netlify.toml` from the repo root is present (it maps `/api/*` to `/.netlify/functions/api/:splat`) |
| API 500 with "Function failed to initialise" | `DATABASE_URL`/`JWT_SECRET` env vars not set, or the Neon string is not the pooled (`-pooler`) one |
| Login works then instantly logs out | JWT mismatch across deploys, or `CLIENT_URL` excludes the origin you browse from (comma-separated list) |
| Cron never fires | Schedules live in the function files (`export const config = { schedule: ... }`); edit them there and redeploy |
| Warm vs cold latency | Functions cold-start runs schema DDL once per container; subsequent requests are warm. Keep `DATABASE_URL` pooled to avoid connection storms |

# Deploying eclearnix — Netlify frontend + Render backend

This is the split topology: the React SPA is served by Netlify and the
Express API runs as a long-lived Node service on Render, talking to Neon
PostgreSQL. One environment variable on each platform glues them together.

| Piece | Platform | Notes |
|---|---|---|
| React SPA | Netlify | static `client/dist`, SPA redirects, immutable asset caching |
| `/api/*` | Netlify → Render | reverse proxy (status 200), same-origin in the browser |
| Express API | Render | persistent Node process from `server/` |
| Cron | Render | `node-cron` runs in-process (`ENGINE_CRON`, `REMINDER_CRON`) — no external scheduler needed |
| Database | Neon | `DATABASE_URL` on Render |

Why the proxy instead of pointing the client at the Render URL directly: the
browser only ever calls same-origin `/api`, so there is no CORS handshake to
configure for the frontend, no second `VITE_API_BASE` build mode to maintain,
and cookies/headers behave exactly as they do on the single-origin deploys.

---

## Netlify side

1. Import the repo (branch `main`). The committed `netlify.toml` supplies the
   build command, publish directory (`client/dist`), redirects and headers —
   leave the UI build settings on their defaults.
2. Site settings → Environment variables, add exactly one:

   | Name | Value |
   |---|---|
   | `API_ORIGIN` | `https://<your-render-service>.onrender.com` (no trailing slash) |

3. Deploy. There are no functions on this site by design — Render owns the
   backend and its cron, and a second engine executor would duplicate nightly
   runs (the engine writes are conflict-guarded, but duplication is noise).

### Verify Netlify

- The SPA loads and deep links (`/admin/reports`) survive refresh.
- `https://<site>.netlify.app/api/health` returns
  `{"ok":true,"database":"postgres","runtime":"postgres"}` — this proves the
  proxy reaches Render; `runtime` is `postgres` because the Render process is
  a plain Node server, not a Workers/Functions runtime.

## Render side (backend already deployed — checklist)

1. Service settings → Environment: confirm
   `DATABASE_URL` (Neon pooled string), `JWT_SECRET`, and `NODE_ENV=production`.
2. Add the Netlify origin to CORS:

   | Name | Value |
   |---|---|
   | `CLIENT_URL` | `https://<site>.netlify.app` (comma-separated with any Vercel/Cloudflare frontends that also call this backend) |

   The proxy forwards the browser's `Origin` header to Render, so the backend
   still needs the Netlify domain in its allow-list even though the browser
   itself stays same-origin.
3. Keep the Start command as `npm start` from the `server/` root
   (`node src/index.js`). Render keeps the process alive, so `node-cron`
   schedules run without any external cron job configuration.
4. Restart/redeploy the service after env changes — env vars are read at
   process start.

### Verify Render

- `https://<service>.onrender.com/api/health` directly returns
  `{"ok":true,...}` (useful to isolate proxy problems from backend ones).
- Admin password-recovery codes print to Render's **Logs** tab — request a
   code at the admin login page and copy the `[admin-recovery] Recovery code …`
   line from there.

## Reproducibility blueprint (optional)

`render.yaml` at the repo root describes the backend service for Render
Blueprints (build/start commands, health check path, env var placeholders).
It does not affect an already-deployed service unless you apply a Blueprint
sync; it exists so the setup can be recreated or handed off.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Netlify `/api/*` returns Netlify's 404 | `API_ORIGIN` env var missing/typo'd — the proxy target is empty |
| `/api/health` via Netlify errors but works on the Render URL directly | Proxy path issue: ensure `netlify.toml` maps `/api/*` → `$API_ORIGIN/api/:splat` and the env var has no trailing slash |
| Login works from the Render URL but fails from the Netlify site | `CLIENT_URL` on Render doesn't include the Netlify domain — add it (comma-separated) and redeploy |
| Logins randomly log out | `JWT_SECRET` differs between backends — make sure only Render serves the API in this topology |
| Nightly engine never runs | Render service sleeping? Enable "Always On" (paid) or ping a keep-alive; check Render logs for the `[cron]` lines |

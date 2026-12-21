# Employee Work Report Portal (PWA)

Mobile-first, installable full-stack portal. Two logins: ADMIN and EMPLOYEE.

**No demo data.** The database starts completely empty. A first-run setup page creates the single admin account; the admin then adds employees from the console. Every screen shows a friendly empty state ("No reports yet") until real data is entered.

---

## 🚀 Quick Deploy

| Platform | Guide | Command |
|---|---|---|
| Vercel | [DEPLOY.md](./DEPLOY.md) | Import repo on vercel.com |
| Cloudflare Workers | [DEPLOY_CLOUDFLARE.md](./DEPLOY_CLOUDFLARE.md) | `npm run deploy:cf` |
| Netlify (frontend) + Render (backend) | [DEPLOY_NETLIFY.md](./DEPLOY_NETLIFY.md) | Netlify: set `API_ORIGIN`; Render: env checklist inside |

### Netlify (frontend) with the backend on Render

Netlify publishes the React SPA and reverse-proxies same-origin `/api/*` to
the Render Node service, which runs Express with Neon PostgreSQL and executes
the nightly engine and reminder sweep through in-process node-cron. Setup:

1. Netlify UI → Site settings → Environment variables:

```
API_ORIGIN = https://<your-render-service>.onrender.com
```

2. Render service → Environment: keep `DATABASE_URL` (Neon pooled),
   `JWT_SECRET`; set `CLIENT_URL` to the Netlify site URL (comma-separated
   with any other frontend origins calling this backend).

**See [DEPLOY_NETLIFY.md](./DEPLOY_NETLIFY.md)** for the full walkthrough,
verification steps and troubleshooting.


### Vercel

1. Push to GitHub
2. Import to Vercel
3. Set environment variables (DATABASE_URL, JWT_SECRET)
4. Deploy!

Your app will be live at `https://your-app.vercel.app` with:
- ✅ Serverless backend (`/api/*`)
- ✅ Static React frontend
- ✅ PostgreSQL on Neon
- ✅ Auto-deploy on git push

### Cloudflare Workers

1. Create a Neon PostgreSQL database (pooled connection string)
2. `npx wrangler login`
3. Set secrets: `npx wrangler secret put DATABASE_URL` and `npx wrangler secret put JWT_SECRET`
4. `npm run deploy:cf`

One Worker serves the React build as static assets and handles `/api/*` via
the same Express app. Nightly jobs run through Cloudflare Cron Triggers.

---

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 18 + Vite + Tailwind CSS (dark-mode `class` strategy) + React Router + Recharts |
| Backend | Node.js 18+ + Express, JWT auth, bcrypt passwords, role-guarded routes |
| Database (local dev) | SQLite via `better-sqlite3` |
| Database (production) | **PostgreSQL on Neon** (set `DATABASE_URL` in `.env`) |
| Database (Cloudflare) | Neon over HTTPS via `@neondatabase/serverless` (`db-cf.js`) |
| Documents | `pdfkit` (PDF), `docx` (Word), `pptxgenjs` (PPT), `xlsx`/CSV |
| Scheduling | `node-cron` nightly absence pass + end-of-day reminders |
| PWA | Web App Manifest, Service Worker, 192/512/maskable PNG icons, offline fallback page, offline queue with reconnect sync |
| Deployment | **Vercel** (serverless `/api`), **Cloudflare Workers** (one Worker serves assets + `/api/*`), or **Netlify frontend + Render backend** (same-origin `/api` proxy to a persistent Node service) |

---

## Features

### Core attendance & reporting
- One report per day (create/edit until midnight, frozen after)
- Paste-friendly single textarea (# heading, * bullet, plain text, 1. numbered)
- Template picker: save often-used work items (per-employee or admin-global)
- Prefilled login/logout from admin-managed office times
- WFH toggle with separate WFH hour window
- Automatic status (Present, Late, Extra Hours, WFH, Absent)
- Warning ladder (Absent → Warning → Final → escalated)
- Nightly engine + on-demand run button
- Calendar month-grid view (colour-coded by status, tap to expand day)

### Team collaboration
- **Team Work Feed** (`/employee/feed` and `/admin/feed`) — WhatsApp-style read-only chat wall showing all submitted reports for the selected date. Auto-refreshes every 30 s. Employees can only post their own report from the form; they cannot post free messages. Each "bubble" shows the author avatar, status badge, times, and expandable work items.
- Project-wise view in All Reports: groups work items by `# heading` across all reports.
- Admin can review and comment on any report; employee sees feedback on their Profile page.
- Admin can fix missed logout times; the edit is logged.

### Admin controls & insights
- Dashboard: today's status counts, leaderboard, absence/late/WFH trend charts
- Filter reports by employee, date range, status, work-text keyword
- Audit log of every config change, password reset, warning, reminder
- Full edit history per report (who, when, late-edit flag)
- Manage weekly offs, holidays, office timings, grace minutes
- One-click daily team summary (WhatsApp/email-ready text)

### Exports & downloads
- 5 formats: PDF / Word / PPT / Excel / CSV
- Employee: download own reports for any range
- Admin: team-wide OR per-employee exports

### UX & performance
- Toast notifications (success, error, info)
- Skeleton loaders on data-heavy pages (dashboard, home, feed)
- Optimistic save state: green flash on the button after successful save
- Fast feed endpoint: single O(1) query with join (no buildPeriodData overhead)
- Indexed DB tables: `report_id`, `user_id`, `date`, speeding up most queries
- Dark mode (pre-paint, no flash)

### PWA & offline
- Installable on phones (Web App Manifest, 192/512/maskable icons)
- Offline queue: submit report offline → badge in header → auto-sync on reconnect
- Service worker caches the shell and API GETs
- Offline fallback page

### Authentication & recovery
- JWT + bcrypt, role-guarded routes (admin vs employee)
- Employee password change (requires current password)
- Admin password recovery via 10-char console code (30-min TTL, hashed)
- Deactivate/reactivate employees (keeps historical reports)

---

## Folder structure

```
eclearnix/
├─ vercel.json           # Vercel deployment config
├─ wrangler.toml         # Cloudflare Workers config (assets + cron + vars)
├─ api/index.js          # Vercel serverless wrapper for Express
├─ workers/
│  ├─ package.json       # CF-only deps: Neon serverless driver, fetch adapter
│  └─ index.js           # Workers entry: fetch() wraps the same Express app;
│                        #   scheduled() runs the nightly engine via Cron Triggers
├─ server/
│  ├─ package.json
│  ├─ .env.example       # copy to .env, fill DATABASE_URL for Neon
│  ├─ data/portal.db     # SQLite only, created at runtime (gitignored)
│  └─ src/
│     ├─ index.js        # Express app factory (createApp) + serverless handler + cron startup
│     ├─ config.js       # env-driven: port, JWT, DB url, SSL flags
│     ├─ db.js           # Runtime dispatch: Workers → db-cf.js; else SQLite (?) <-> PostgreSQL ($n)
│     ├─ db-cf.js        # Cloudflare adapter: Neon over HTTPS, schema inlined (no filesystem)
│     ├─ schema.sql      # SQLite DDL (AUTOINCREMENT, INTEGER)
│     ├─ schema.pg.sql   # PostgreSQL DDL (SERIAL, identical structure)
│     ├─ jobs/nightly.js # node-cron: ENGINE_CRON + REMINDER_CRON
│     ├─ middleware/auth.js # JWT verify + role guard
│     ├─ routes/         # auth, reports, admin, features, feed
│     ├─ services/       # rules, engine, parser, reportData, exporters
│     └─ utils/dates.js
│
├─ client/
│  ├─ index.html         # pre-paint theme script (no flash)
│  ├─ .env.production    # VITE_API_BASE=/api for Vercel
│  ├─ public/
│  │  ├─ manifest.webmanifest
│  │  ├─ sw.js           # service worker
│  │  ├─ offline.html
│  │  └─ icons/          # favicon.svg + 192/512/maskable PNG
│  └─ src/
│     ├─ api.js          # axios + VITE_API_BASE
│     ├─ offline.js      # offline queue + reconnect flush
│     ├─ auth/AuthContext.jsx
│     ├─ components/     # Layout, Toast, Skeleton, UI kit
│     └─ pages/          # Setup, Login, TodayReport, Feed, Dashboard, etc.
│
└─ DEPLOY.md            # Vercel deployment guide
   DEPLOY_CLOUDFLARE.md # Cloudflare Workers deployment guide
```

---

## Setup

### Local development (SQLite)

```powershell
# Install all dependencies
npm run install:all

# Start backend (terminal 1)
cd server
npm start          # API on http://localhost:4000, creates SQLite automatically

# Start frontend (terminal 2)
cd client
npm run dev        # UI on http://localhost:5173 (proxies /api to :4000)
```

First run → open the app → "Create the admin account" banner → `/setup` → fill name / email / password → sign in at `/admin/login`.

Reset to empty: `cd server && npm run reset-db` then restart.

### Production on Vercel

**See [DEPLOY.md](./DEPLOY.md)** for complete step-by-step guide.

**Production on Cloudflare Workers:** see
[DEPLOY_CLOUDFLARE.md](./DEPLOY_CLOUDFLARE.md) — `npm run deploy:cf` after
setting `DATABASE_URL` and `JWT_SECRET` as wrangler secrets.

**Quick summary:**
1. Create Neon PostgreSQL database (free)
2. Push to GitHub
3. Import to Vercel
4. Set environment variables:
   - `DATABASE_URL` — Neon pooled connection string
   - `JWT_SECRET` — random secret (32+ chars)
   - `CLIENT_URL` — your Vercel app URL
   - `NODE_ENV=production`
5. Deploy!

---

## Environment Variables

### Required for Production

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string from Neon | `postgresql://user:pass@ep-xxx.aws.neon.tech/neondb?sslmode=require` |
| `JWT_SECRET` | Random secret for JWT tokens (32+ chars) | `your-super-secret-key-change-in-production` |
| `CLIENT_URL` | Comma-separated frontend URLs allowed by CORS (Vercel **and/or** Cloudflare **and/or** Netlify) | `https://your-app.vercel.app,https://eclearnix.x.workers.dev,https://main--eclearnix.netlify.app` |
| `NODE_ENV` | Environment mode | `production` |

### Optional

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port (local dev only) | `4000` |
| `ENGINE_CRON` | Nightly engine schedule | `0 2 * * *` (2 AM) |
| `REMINDER_CRON` | Reminder schedule | `30 17 * * *` (5:30 PM) |

---

## API routes

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | — | `{ ok, database }` — shows `sqlite` or `postgres` |
| GET | `/api/auth/setup-required` | — | `true` while no admin exists |
| POST | `/api/auth/setup` | — (once) | Create the admin on first run |
| POST | `/api/auth/login` | — | `{ token, user }` — `portal` field enforces the right login page |
| GET | `/api/auth/me` | JWT | Current user |
| PUT | `/api/auth/password` | JWT | Change own password (requires current password) |
| POST | `/api/auth/forgot-password` | — | Generate a 30-min console recovery code for the admin |
| POST | `/api/auth/reset-password` | — | Complete admin recovery with the console code |
| GET | `/api/reports/defaults` | employee | Admin-managed login/logout prefill times |
| POST | `/api/reports` | employee | Create / edit today's report (one per day, until midnight) |
| GET | `/api/reports/my?start&end&q=` | employee | Own reports with work items; `q` searches work text |
| GET | `/api/reports/my/summary?type=day\|week\|month&ref=` | employee | Totals + today's saved report |
| GET | `/api/reports/my/warnings` | employee | Warning history |
| GET | `/api/reports/my/file?format&start&end` | employee | PDF / Word / PPT / Excel / CSV |
| GET | `/api/admin/employees` | admin | Employee list with warning counts |
| POST | `/api/admin/employees` | admin | Add employee |
| PUT | `/api/admin/employees/:id` | admin | Edit / deactivate |
| POST | `/api/admin/employees/:id/reset-password` | admin | Reset password |
| GET/PUT | `/api/admin/settings` | admin | Office timings, grace, weekly offs |
| GET/POST/DELETE | `/api/admin/holidays[/:date]` | admin | Holiday CRUD |
| GET | `/api/admin/reports?user_id&start&end&status&q=` | admin | Filtered reports with full work items |
| GET | `/api/admin/dashboard` | admin | Today status counts, leaderboard, charts |
| GET | `/api/admin/download?format&type&ref&user_id&start&end` | admin | Per-employee or team export |
| GET | `/api/admin/work-items?start&end&user_id=` | admin | Flat work-item rows (Excel model) |
| GET | `/api/admin/audit` | admin | Audit trail |
| POST | `/api/admin/run-engine` | admin | Trigger absence/warning engine on demand |
| GET | `/api/features/templates` | employee | List own + global templates |
| POST | `/api/features/templates` | employee | Save a template |
| DELETE | `/api/features/templates/:id` | employee | Delete own template |
| GET | `/api/features/comments/:reportId` | employee/admin | Admin review comments on a report |
| POST | `/api/features/comments/:reportId` | admin | Add/update review status and comment |
| GET | `/api/features/edits/:reportId` | admin | Full edit history for a report |
| POST | `/api/features/admin/logout-fix/:reportId` | admin | Fill missing logout (logged as late admin edit) |
| GET | `/api/features/team-summary/:date` | admin | Daily team summary (cached or generated) |
| POST | `/api/features/team-summary/:date` | admin | Regenerate and save team summary |
| GET | `/api/feed/today?date=` | employee/admin | All submitted reports for a date, reverse-chronological |

---

## Accounts (after first-run setup)

| Role | How created | Default password |
|---|---|---|
| Admin | `/setup` on first boot | The password you choose |
| Employee | Admin → Employees → Add | `Welcome@123` (or custom) |

Admin can reset any employee password at any time. Employees change their own password from the Profile page. Admin recovers their own password via the two-step console-code flow.

---

## Admin forgot-password recovery

No SMTP is configured; recovery works via the server console:

1. Click **"Recover admin access"** on the admin login page (or go to `/admin/forgot`).
2. Enter the admin email and click **"Send recovery code"**.
3. On the **server console** (or hosting platform logs) look for a line like:
   ```
   [admin-recovery] Recovery code for admin@you.com: 9DC1CE30D2 (valid 30 minutes)
   ```
4. Enter the email, the 10-character code, and a new password.

The code is stored hashed and expires in 30 minutes.

---

## Rules

- Fixed office window set by admin (default 09:00–18:30, 10-minute grace). Login time and logout time fields are **prefilled** from these defaults and shown first on the report form.
- **Late**: login past start + grace → status *Late*.
- **Absent**: no report on a working day → marked nightly by the engine.
- **Extra Hours**: logout past the office end plus WFH window → extra hours shown for confirmation with an optional reason.
- **WFH**: reported with WFH toggle, no lateness and no extra time → status *WFH*.
- **Early logout**: flagged on the report and shown in exports.
- **Weekly offs**: admin-managed checkboxes (default Sat + Sun). The working-day calculation and the engine both respect them.
- **Warning ladder**: 1st miss → Warning, 2nd → Final Warning, 3rd+ → escalated to admin.
- **Nightly job** (`ENGINE_CRON`, default 02:00): marks absences, advances the warning ladder, records reminders.

---

## Offline (PWA)

- Installable on phones from the browser's "Add to Home Screen" prompt.
- The service worker caches the app shell so it opens offline.
- **Offline report submission**: filling "Today's Report" offline queues the payload in `localStorage`. A badge in the header shows the queue count. On reconnect the queue is flushed automatically.
- Offline fallback page (`/offline.html`) is shown for navigations that miss the cache entirely.
- Regenerate PNG icons after editing the SVG: `cd client && npm run icons`.

---

## Tests

```powershell
cd server && npm test    # 25 node:test cases, all pass
```

Covers: office + WFH hour totals, extra-hour computation, 10-minute grace boundary, early-logout flagging, status precedence, absence classification, warning ladder, working-day calculation with holidays and configurable weekly offs, report-layout date/time formatting, pasted-text parsing, and export-completeness.

---

## Notes

- Change `JWT_SECRET` in production. The default dev secret is public.
- Reminders are logged (`reminders` table + server console). Wire an SMTP/email sender inside `server/src/services/engine.js` when real email is needed.
- The service worker only registers in production builds. Run `npm run dev` normally; for the full PWA experience run `npm run build && npm run preview`.
- **Cron jobs** (nightly engine, reminders) work in long-running server mode — which is exactly how Render runs `server/`, so no scheduler setup is needed there. On Vercel serverless, use [Vercel Cron](https://vercel.com/docs/cron-jobs) or trigger the engine manually from Admin Dashboard. On Cloudflare Workers, they run through Cron Triggers declared in `wrangler.toml`. (Netlify serves the frontend only in the Render-backend topology.)

---

## License

MIT

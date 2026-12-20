# Employee Work Report Portal (PWA)

Mobile-first, installable full-stack portal. Two logins: ADMIN and EMPLOYEE.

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

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 18 + Vite + Tailwind CSS (dark-mode `class` strategy) + React Router + Recharts |
| Backend | Node.js 18+ + Express, JWT auth, bcrypt passwords, role-guarded routes |
| Database (local dev) | SQLite via `better-sqlite3` |
| Database (production) | **PostgreSQL on Neon** (set `DATABASE_URL` in `.env`) |
| Documents | `pdfkit` (PDF), `docx` (Word), `pptxgenjs` (PPT), `xlsx`/CSV |
| Scheduling | `node-cron` nightly absence pass + end-of-day reminders |
| PWA | Web App Manifest, Service Worker, 192/512/maskable PNG icons, offline fallback page, offline queue with reconnect sync |

---

## Connecting to Neon PostgreSQL (live data)

1. **Create a Neon project** at [neon.tech](https://neon.tech). It is free for the first project.
2. In the Neon console go to **Connection Details → Pooled connection** and copy the string; it looks like:
   ```
   postgresql://user:password@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require
   ```
3. Create `server/.env` from the example and paste the string:
   ```
   DATABASE_URL=postgresql://user:password@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require
   JWT_SECRET=change-me-in-production
   ```
4. `npm start` in `server/`. On first boot the server runs `schema.pg.sql` against your Neon database (all `CREATE TABLE IF NOT EXISTS`) so it is idempotent.
5. Open the app, complete the first-run setup, and all data flows directly into Neon in real-time.

The same code runs against **SQLite locally** when `DATABASE_URL` is unset — no changes needed to switch between the two environments.

---

## Folder structure

```
eclearnix/
├─ server/
│  ├─ package.json
│  ├─ .env.example             # copy to .env, fill DATABASE_URL for Neon
│  ├─ data/portal.db           # SQLite only, created at runtime (gitignored)
│  └─ src/
│     ├─ index.js              # Express app + async DB init + cron startup
│     ├─ config.js             # env-driven: port, JWT, DB url, SSL flags
│     ├─ db.js                 # Dual-dialect adapter: SQLite (?) <-> PostgreSQL ($n)
│     │                        # q(), one(), run(), withTransaction(), auditLog()
│     ├─ schema.sql            # SQLite DDL (AUTOINCREMENT, INTEGER)
│     ├─ schema.pg.sql         # PostgreSQL DDL (SERIAL, identical structure)
│     ├─ jobs/nightly.js       # node-cron: ENGINE_CRON + REMINDER_CRON
│     ├─ middleware/auth.js    # JWT verify + role guard
│     ├─ routes/
│     │  ├─ auth.js            # setup, login, me, password-change,
│     │  │                     # forgot-password, reset-password
│     │  ├─ reports.js         # timing defaults, submit/edit, own listings,
│     │  │                     # summaries, warnings, downloads
│     │  └─ admin.js           # employees CRUD, settings/holidays, dashboard,
│     │                        # report filter, downloads, audit, engine trigger
│     ├─ services/
│     │  ├─ rules.js           # hours / late / extra / status / warning (pure, tested)
│     │  ├─ settingsService.js # async read/write of office timings + weekly offs
│     │  ├─ engine.js          # async absence/warning/reminder engine
│     │  ├─ parser.js          # pasted-text -> work items
│     │  ├─ reportData.js      # async canonical period datasets for views & exports
│     │  └─ exporters/         # pdf.js / docx.js / pptx.js / sheets.js
│     └─ utils/dates.js
│
├─ client/
│  ├─ index.html               # pre-paint theme script (no flash)
│  ├─ public/
│  │  ├─ manifest.webmanifest
│  │  ├─ sw.js                 # service worker: shell precache, offline fallback
│  │  ├─ offline.html
│  │  └─ icons/                # favicon.svg + 192/512/maskable PNG
│  ├─ scripts/make-icons.mjs   # regenerate PNGs: npm run icons
│  └─ src/
│     ├─ api.js                # axios + VITE_API_BASE for hosted deployments
│     ├─ offline.js            # offline queue + reconnect flush
│     ├─ auth/AuthContext.jsx
│     ├─ components/           # Layout (sidebar + bottom nav + big logout)
│     │                        # UI kit (Card, Stat, Badge, ReportCard, …)
│     └─ pages/
│        ├─ Setup.jsx          # first-run admin account creation
│        ├─ Login.jsx          # employee + admin portals, forgot-password link
│        ├─ ForgotPassword.jsx # 2-step admin recovery via console code
│        ├─ TodayReport.jsx    # prefilled times, WFH toggle, auto bullets,
│        │                     # extra-hours reason, live preview, offline queue
│        ├─ EmployeeHome.jsx   # week at a glance
│        ├─ MyReports.jsx      # day/week/month/custom + search + 5 download formats
│        ├─ Profile.jsx        # employee: details, month stats, password, big logout
│        ├─ AdminDashboard.jsx # statuses, leaderboard, charts, run-engine button
│        ├─ AllReports.jsx     # filter by employee / status / keyword + team download
│        ├─ ManageEmployees.jsx
│        ├─ AdminSettings.jsx  # timings, weekly offs checkboxes, holidays, engine
│        ├─ AdminProfile.jsx   # admin details, all-controls hub, password, big logout
│        └─ AuditLog.jsx
│
└─ README.md
```

---

## Setup

### Local development (SQLite)

```powershell
cd server
npm install
npm start          # API on http://localhost:4000, creates SQLite automatically

cd client          # second terminal
npm install
npm run dev        # UI on http://localhost:5173 (proxies /api to :4000)
```

First run → open the app → "Create the admin account" banner → `/setup` → fill name / email / password → sign in at `/admin/login`.

Reset to empty: `cd server && npm run reset-db` then restart.

### Production on Neon

```powershell
# server/.env
PORT=4000
JWT_SECRET=<a-long-random-secret>
DATABASE_URL=postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require

# start
cd server && npm start
```

The server runs `schema.pg.sql` on startup (idempotent, safe to run repeatedly). The same first-run setup flow creates the admin account directly in Neon.

For the **frontend on a hosted domain** set `VITE_API_BASE` to the API URL before building:

```powershell
# client/.env.production
VITE_API_BASE=https://your-api-domain.com/api
```

Then: `cd client && npm run build` → deploy `client/dist`.

---

## Accounts (after first-run setup)

| Role | How created | Default password |
|---|---|---|
| Admin | `/setup` on first boot | The password you choose |
| Employee | Admin → Employees → Add | `Welcome@123` (or custom) |

Admin can reset any employee password at any time. Employees change their own password from the Profile page. Admin recovers their own password via the two-step console-code flow (see below).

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

The code is stored hashed and expires in 30 minutes. Wrong-code attempts return 401.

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

## Dark mode

Dark mode is implemented with Tailwind's `class` strategy (not `media`). The theme is applied **before the first paint** via an inline script in `index.html`, so there is no flash on hard reload. The toggle in the header persists to `localStorage` (key `wrp_theme`). Native controls (date/time pickers, selects, scrollbars) also follow the mode via `color-scheme: dark | light` on `<html>`.

---

## Rules

- Fixed office window set by admin (default 09:00–18:30, 10-minute grace). Login time and logout time fields are **prefilled** from these defaults and shown first on the report form; employees change them to their real times.
- **Late**: login past start + grace → status *Late*.
- **Absent**: no report on a working day → marked nightly by the engine. The engine never judges days before an employee's creation date or before the earliest report in the system.
- **Extra Hours**: logout past the office end plus WFH window → extra hours shown for confirmation with an optional reason.
- **WFH**: reported with WFH toggle, no lateness and no extra time → status *WFH*.
- **Early logout**: flagged on the report and shown in exports.
- **Weekly offs**: admin-managed checkboxes (default Sat + Sun). The working-day calculation and the engine both respect them.
- **Warning ladder**: 1st miss → Warning, 2nd → Final Warning, 3rd+ → escalated to admin.
- **Nightly job** (`ENGINE_CRON`, default 02:00): marks absences, advances the warning ladder, records reminders. Admins can run it on-demand from Settings or Dashboard.

---

## Offline (PWA)

- Installable on phones from the browser's "Add to Home Screen" prompt.
- The service worker caches the app shell so it opens offline. Last-seen API GET responses are served from cache when offline.
- **Offline report submission**: filling "Today's Report" offline queues the payload in `localStorage`. A badge in the header shows the queue count. On reconnect (or at startup when already online) the queue is flushed automatically. Same-date entries replace each other; validation failures are dropped, network failures stay queued.
- Offline fallback page (`/offline.html`) is shown for navigations that miss the cache entirely.
- Regenerate PNG icons after editing the SVG: `cd client && npm run icons`.

---

## Tests

```powershell
cd server && npm test    # 25 node:test cases, all pass
```

Covers: office + WFH hour totals, extra-hour computation, 10-minute grace boundary, early-logout flagging, status precedence (Late > Extra Hours > WFH > Present; Absent when unreported), absence classification, warning ladder, working-day calculation with holidays and configurable weekly offs, report-layout date/time formatting, pasted-text parsing, and export-completeness (every work item appears in PDF, PPT, CSV; PPT continuation splits; team dividers; binary document generation for all three formats).

---

## Deploying (summary)

| What | How |
|---|---|
| API on Render / Railway / Fly | Set `DATABASE_URL`, `JWT_SECRET`, `PORT`. Push `server/`. Run command: `npm start`. |
| Frontend on Vercel / Netlify | Set `VITE_API_BASE=https://your-api.example.com/api`. Build command: `npm run build`. Publish dir: `client/dist`. |
| Database | Create a free Neon project, copy the **pooled** connection string into `DATABASE_URL`. |
| CORS | For cross-origin hosting, set `cors({ origin: 'https://your-frontend.example.com' })` in `server/src/index.js`. |

---

## Notes

- Change `JWT_SECRET` in production. The default dev secret is public.
- Reminders are logged (`reminders` table + server console). Wire an SMTP/email sender inside `server/src/services/engine.js` when real email is needed.
- The service worker only registers in production builds (Vite sets `import.meta.env.PROD`). Run `npm run dev` normally; for the full PWA experience run `npm run build && npm run preview`.

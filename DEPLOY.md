# Vercel Deployment Guide

This project is configured for **easy one-click Vercel deployment** using a monorepo structure.

---

## 🚀 Quick Deploy (Recommended)

### Option 1: Deploy via Vercel Dashboard (Easiest)

1. **Push to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/yourusername/eclearnix.git
   git push -u origin main
   ```

2. **Import to Vercel**
   - Go to [vercel.com](https://vercel.com) and sign in
   - Click **"Add New Project"**
   - Import your GitHub repository
   - Vercel will auto-detect the configuration from `vercel.json`

3. **Set Environment Variables** in Vercel Dashboard → Settings → Environment Variables:
   ```
   DATABASE_URL=postgresql://user:pass@ep-xxx.aws.neon.tech/neondb?sslmode=require
   JWT_SECRET=your-long-random-secret-here
   CLIENT_URL=https://your-app.vercel.app
   NODE_ENV=production
   ```

4. **Deploy** — Click "Deploy" and Vercel will:
   - Build the React client (`client/dist`)
   - Deploy the Express API as serverless functions
   - Route `/api/*` to the backend, everything else to the frontend

5. **Done!** Your app is live at `https://your-app.vercel.app`

---

### Option 2: Deploy via Vercel CLI

```bash
# Install Vercel CLI
npm i -g vercel

# Login
vercel login

# Deploy (from project root)
vercel

# Follow prompts, then set environment variables:
vercel env add DATABASE_URL
vercel env add JWT_SECRET
vercel env add CLIENT_URL

# Deploy to production
vercel --prod
```

---

## 📦 Project Structure

```
eclearnix/
├── vercel.json          # Vercel build & routing config
├── package.json         # Root workspace config
├── api/
│   └── index.js        # Serverless entry point (wraps Express)
├── client/
│   ├── package.json
│   ├── .env.production # VITE_API_BASE=/api (same domain)
│   └── dist/           # Built React app (auto-generated)
└── server/
    ├── package.json
    └── src/
        └── index.js    # Express app (exports for serverless)
```

---

## 🔧 How It Works

1. **Vercel builds the client** using `@vercel/static-build`
   - Runs `npm run vercel-build` in `client/`
   - Outputs to `client/dist/`

2. **Vercel deploys the API** using `@vercel/node`
   - Wraps `server/src/index.js` as serverless functions
   - Each API request spins up a function instance

3. **Routing** (defined in `vercel.json`):
   ```
   /api/* → server/src/index.js (Express serverless)
   /*     → client/dist (static React SPA)
   ```

4. **Database**: PostgreSQL on [Neon](https://neon.tech) (set `DATABASE_URL`)

---

## ⚙️ Environment Variables (Required)

Set these in Vercel Dashboard → Your Project → Settings → Environment Variables:

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string from Neon | `postgresql://user:pass@ep-xxx.aws.neon.tech/neondb?sslmode=require` |
| `JWT_SECRET` | Random secret for JWT tokens (32+ chars) | `your-super-secret-key-change-in-production` |
| `CLIENT_URL` | Your Vercel app URL (for CORS) | `https://your-app.vercel.app` |
| `NODE_ENV` | Environment mode | `production` |

**Optional** (cron jobs won't work in serverless by default):
- `ENGINE_CRON` / `REMINDER_CRON` — For scheduled jobs, use [Vercel Cron](https://vercel.com/docs/cron-jobs) or external scheduler

---

## 🗄️ Database Setup (Neon)

1. Create a free PostgreSQL database at [neon.tech](https://neon.tech)
2. Copy the **Pooled Connection** string from the dashboard
3. Add it as `DATABASE_URL` in Vercel environment variables
4. The app will auto-create tables on first request

---

## 🧪 Test Locally Before Deploying

```bash
# Install all dependencies
npm run install:all

# Start backend (terminal 1)
cd server
npm start

# Start frontend (terminal 2)
cd client
npm run dev
```

Visit `http://localhost:5173` — the client proxies `/api` to `localhost:4000`

---

## 🔄 Redeploy After Changes

```bash
git add .
git commit -m "Updated features"
git push origin main
```

Vercel auto-deploys on every push to `main`.

---

## 📱 PWA Features

After deployment, users can:
- Install the app on mobile (Add to Home Screen)
- Use offline (service worker caches the app shell)
- Submit reports offline → auto-sync on reconnect

---

## 🛠️ Troubleshooting

### "Cannot find module" errors
- Check `vercel.json` paths match your folder structure
- Ensure `server/src/index.js` exports `app` with `module.exports = app`

### CORS errors
- Set `CLIENT_URL` to your Vercel domain in environment variables
- Check `server/src/index.js` CORS config allows your domain

### Database connection fails
- Verify `DATABASE_URL` is set in Vercel
- Use **Pooled Connection** string from Neon (not direct)
- Ensure `?sslmode=require` is in the connection string

### Cron jobs don't run
- Vercel serverless functions are stateless, so `node-cron` won't work
- Use [Vercel Cron](https://vercel.com/docs/cron-jobs) or an external scheduler (Render Cron, EasyCron)
- Or manually trigger engine from Admin Dashboard

---

## 📚 Additional Resources

- [Vercel Docs](https://vercel.com/docs)
- [Neon PostgreSQL](https://neon.tech/docs)
- [Vercel Environment Variables](https://vercel.com/docs/concepts/projects/environment-variables)
- [Vercel Cron Jobs](https://vercel.com/docs/cron-jobs)

---

## 🎉 That's It!

Your app is production-ready with:
- ✅ Single-command deployment
- ✅ Auto-scaling serverless backend
- ✅ Fast global CDN for frontend
- ✅ Free PostgreSQL database
- ✅ HTTPS & custom domains included
- ✅ Auto-deploy on git push

**Default credentials after first deployment:**
1. Visit your Vercel URL
2. Complete the `/setup` flow to create the admin account
3. Login at `/admin/login` with your credentials

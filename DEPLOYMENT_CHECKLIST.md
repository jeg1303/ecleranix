# ✅ Vercel Deployment Checklist

Use this checklist to ensure smooth deployment to Vercel.

---

## 📋 Pre-Deployment

### 1. Database Setup
- [ ] Created Neon PostgreSQL database at [neon.tech](https://neon.tech)
- [ ] Copied **Pooled Connection** string (not direct connection)
- [ ] Connection string includes `?sslmode=require`

### 2. Code Preparation
- [ ] All changes committed to git
- [ ] Tests passing: `cd server && npm test`
- [ ] Build successful: `cd client && npm run build`
- [ ] No sensitive data in code (API keys, passwords, etc.)
- [ ] `.env` file is NOT committed (in `.gitignore`)

### 3. Git Repository
- [ ] Repository pushed to GitHub/GitLab/Bitbucket
- [ ] Repository is public OR you have Vercel access to private repos
- [ ] Main branch is `main` or `master`

---

## 🚀 Vercel Deployment

### 1. Import Project
- [ ] Signed in to [vercel.com](https://vercel.com)
- [ ] Clicked "Add New Project"
- [ ] Imported GitHub repository
- [ ] Vercel detected `vercel.json` configuration

### 2. Environment Variables (CRITICAL)
Set these in Vercel Dashboard → Project → Settings → Environment Variables:

- [ ] **DATABASE_URL** (required)
  ```
  postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require
  ```

- [ ] **JWT_SECRET** (required) — 32+ random characters
  ```
  your-long-random-secret-change-in-production-abc123
  ```

- [ ] **CLIENT_URL** (required)
  ```
  https://your-app-name.vercel.app
  ```
  (Update after first deploy with actual Vercel URL)

- [ ] **NODE_ENV** (required)
  ```
  production
  ```

**Optional** (cron jobs):
- [ ] `ENGINE_CRON` = `0 2 * * *` (2 AM daily)
- [ ] `REMINDER_CRON` = `30 17 * * *` (5:30 PM daily)

### 3. Deploy
- [ ] Clicked "Deploy"
- [ ] Build completed successfully
- [ ] Deployment URL received (e.g., `https://your-app.vercel.app`)

---

## ✅ Post-Deployment Verification

### 1. Health Check
- [ ] Visit `https://your-app.vercel.app/api/health`
- [ ] Response shows: `{"ok":true,"database":"postgres"}`

### 2. First-Run Setup
- [ ] Visit `https://your-app.vercel.app`
- [ ] "Create admin account" banner appears
- [ ] Completed `/setup` flow
- [ ] Logged in at `/admin/login`

### 3. Core Features Test
- [ ] Dashboard loads without errors
- [ ] Added an employee
- [ ] Employee can login
- [ ] Employee submits a report
- [ ] Admin sees report in All Reports
- [ ] Team Feed shows the report
- [ ] Dark mode toggle works
- [ ] PWA install prompt appears on mobile

### 4. Database Connection
- [ ] Check Vercel logs for database connection errors
- [ ] Neon dashboard shows active connections
- [ ] No "connection refused" or SSL errors

---

## 🔧 Configuration Updates

### Update CLIENT_URL After First Deploy
1. Copy your Vercel deployment URL: `https://your-app.vercel.app`
2. Go to Vercel → Project → Settings → Environment Variables
3. Update `CLIENT_URL` to your actual URL
4. Redeploy: Vercel → Deployments → ⋯ → Redeploy

### Custom Domain (Optional)
- [ ] Go to Vercel → Project → Settings → Domains
- [ ] Add custom domain: `yourcompany.com`
- [ ] Update DNS records (Vercel provides instructions)
- [ ] Update `CLIENT_URL` to custom domain
- [ ] Redeploy

---

## 🛠️ Troubleshooting

### Build Fails
**Check:**
- [ ] `vercel.json` paths are correct
- [ ] `client/package.json` has `vercel-build` script
- [ ] All dependencies in `package.json` files
- [ ] No syntax errors: `node -c server/src/index.js`

**Solution:** Check Vercel build logs for specific error

### API Returns 500 Error
**Check:**
- [ ] `DATABASE_URL` is set in environment variables
- [ ] Database URL is **pooled** connection string
- [ ] `JWT_SECRET` is set
- [ ] Check Vercel function logs for errors

**Solution:** Vercel → Project → Logs → Functions

### CORS Errors
**Check:**
- [ ] `CLIENT_URL` matches your Vercel domain exactly
- [ ] No trailing slash in `CLIENT_URL`
- [ ] Headers include `credentials: true` in api.js

**Solution:** Update `CLIENT_URL` and redeploy

### Database Connection Fails
**Check:**
- [ ] Neon database is not suspended (free tier sleeps after inactivity)
- [ ] Connection string includes `?sslmode=require`
- [ ] Using **pooled** connection (has `-pooler` in hostname)
- [ ] Neon dashboard shows no errors

**Solution:** Wake up Neon database or check connection string

### Cron Jobs Don't Run
**Note:** Vercel serverless functions don't support `node-cron`

**Solutions:**
1. Use [Vercel Cron Jobs](https://vercel.com/docs/cron-jobs) (create `vercel.json` cron config)
2. Use external scheduler (EasyCron, cron-job.org)
3. Trigger manually from Admin Dashboard → Settings → "Run Engine"

---

## 📱 Mobile App Testing

### PWA Install
- [ ] Visit site on mobile Chrome/Safari
- [ ] "Add to Home Screen" prompt appears
- [ ] Installed app opens in standalone mode
- [ ] App icon shows on home screen

### Offline Mode
- [ ] Submit report while online
- [ ] Turn on airplane mode
- [ ] Try submitting report → queued in header badge
- [ ] Turn off airplane mode → report auto-syncs

---

## 🔐 Security Checklist

- [ ] `JWT_SECRET` is long (32+ chars) and random
- [ ] `.env` file is in `.gitignore`
- [ ] No hardcoded secrets in code
- [ ] CORS restricted to your domain (`CLIENT_URL`)
- [ ] Neon database requires SSL (`?sslmode=require`)
- [ ] Admin passwords are strong (enforced by setup)

---

## 📊 Monitoring

### Vercel Dashboard
- [ ] Bookmark: `https://vercel.com/yourteam/eclearnix`
- [ ] Check Analytics for traffic
- [ ] Monitor Function Logs for errors
- [ ] Set up alerts for failed deployments

### Neon Dashboard
- [ ] Check active connections
- [ ] Monitor database size
- [ ] Review query performance
- [ ] Set up backup schedule

---

## 🎉 You're Live!

Your Employee Work Report Portal is now deployed and production-ready.

**Share with your team:**
```
🚀 New portal is live!
👉 https://your-app.vercel.app

Admin: Use your setup credentials to login
Employees: Request account from admin

📱 Install as app:
- Chrome/Safari → Menu → "Add to Home Screen"
- Works offline!
```

---

## 📚 Next Steps

1. **Train admin** on:
   - Adding employees
   - Setting office timings
   - Running daily engine
   - Reviewing reports

2. **Train employees** on:
   - Submitting daily reports
   - Using templates
   - Team feed
   - Profile & password change

3. **Monitor for first week**:
   - Check logs daily
   - Verify engine runs at 2 AM
   - Ensure employees can submit reports
   - Test all export formats

4. **Customize**:
   - Add company logo in header
   - Customize toast messages
   - Add welcome email templates
   - Set up backup cron jobs

---

**Need help?** Check:
- [DEPLOY.md](./DEPLOY.md) — Full deployment guide
- [QUICKSTART.md](./QUICKSTART.md) — Quick reference
- [README.md](./README.md) — Complete features & API docs
- Vercel Docs: https://vercel.com/docs
- Neon Docs: https://neon.tech/docs

# ⚡ Quick Start

## 🏠 Local Development (5 minutes)

### 1. Install Dependencies
```powershell
npm run install:all
```

### 2. Start Backend
```powershell
cd server
npm start
```
✅ API running on `http://localhost:4000` with SQLite

### 3. Start Frontend (new terminal)
```powershell
cd client
npm run dev
```
✅ UI running on `http://localhost:5173`

### 4. Create Admin Account
1. Open `http://localhost:5173`
2. Click "Create the admin account"
3. Fill: Name, Email, Password
4. Login at `/admin/login`

### 5. Add Employees
- Admin Dashboard → Employees → Add Employee
- Default password: `Welcome@123`

---

## ☁️ Deploy to Vercel (10 minutes)

### 1. Create Neon Database (Free)
1. Go to [neon.tech](https://neon.tech)
2. Create a new project
3. Copy the **Pooled Connection** string:
   ```
   postgresql://user:pass@ep-xxx.aws.neon.tech/neondb?sslmode=require
   ```

### 2. Push to GitHub
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/yourusername/eclearnix.git
git push -u origin main
```

### 3. Deploy on Vercel
1. Go to [vercel.com](https://vercel.com)
2. Click "Add New Project"
3. Import your GitHub repo
4. Add environment variables:
   - `DATABASE_URL` = your Neon connection string
   - `JWT_SECRET` = any long random string (32+ chars)
   - `CLIENT_URL` = `https://your-app.vercel.app`
   - `NODE_ENV` = `production`
5. Click "Deploy"

### 4. Done!
Your app is live at `https://your-app.vercel.app`

---

## 📱 Test Offline Mode

1. Build production: `cd client && npm run build && npm run preview`
2. Open `http://localhost:4173`
3. Open DevTools → Network → Toggle "Offline"
4. Try navigating — app still works!
5. Submit a report offline → see queue badge in header
6. Toggle online → queue auto-syncs

---

## 🧪 Run Tests

```powershell
cd server
npm test
```

25 tests covering rules engine, exports, parsing, and date logic.

---

## 🔄 Reset Database (Local Only)

```powershell
cd server
npm run reset-db
```

Deletes `server/data/portal.db` and you start fresh.

---

## 📚 Next Steps

- **Full deployment guide**: [DEPLOY.md](./DEPLOY.md)
- **Features & API**: [README.md](./README.md)
- **Environment variables**: [.env.example](./.env.example)

---

## 🆘 Common Issues

### "Cannot connect to database"
- **Local**: SQLite auto-creates, no config needed
- **Production**: Check `DATABASE_URL` is set in Vercel environment variables

### CORS errors
- Set `CLIENT_URL` environment variable to your Vercel domain
- For local dev, CORS is open by default

### Build fails on Vercel
- Check `vercel.json` paths match your folder structure
- Verify `client/` and `server/` both have `package.json`

### Cron jobs don't run on Vercel
- Serverless functions are stateless, so `node-cron` won't work
- Use Vercel Cron Jobs or trigger engine manually from Admin Dashboard

---

## 💡 Pro Tips

1. **Custom domain**: Add in Vercel → Domains → yourcompany.com
2. **Preview deployments**: Every PR gets its own preview URL
3. **Environment per branch**: Set different DB for staging/production
4. **Monitor logs**: Vercel Dashboard → Your Project → Logs
5. **Team invites**: Vercel supports team accounts and collaboration

---

**That's it! You're ready to go.** 🚀

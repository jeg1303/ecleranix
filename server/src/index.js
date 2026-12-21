const express = require('express');
const cors = require('cors');
const config = require('./config');
const { init } = require('./db');
const authRoutes = require('./routes/auth');
const reportRoutes = require('./routes/reports');
const adminRoutes = require('./routes/admin');
const featureRoutes = require('./routes/features');
const feedRoutes = require('./routes/feed');
const { startScheduledJobs } = require('./jobs/nightly');

/**
 * Build and return the fully-configured Express app with the database
 * initialised. Shared by three entry points:
 *   - standalone Node (this file, run directly)
 *   - Vercel serverless (api/index.js re-exports this module's handler)
 *   - Cloudflare Workers (workers/index.js wraps the app in a fetch adapter)
 */
async function createApp() {
  await init(); // SQLite locally, PostgreSQL (Neon) when DATABASE_URL is set,
                // Neon-over-HTTP when CF_WORKERS=1 (Cloudflare Workers)

  const app = express();

  // CORS - allow all origins in development; a specific origin (or a
  // comma-separated list of them) in production. The list exists because the
  // same backend serves several frontends (Vercel, Cloudflare Workers assets,
  // Netlify): set CLIENT_URL="https://a.vercel.app,https://b.pages.dev".
  const corsOrigins = process.env.NODE_ENV === 'production'
    ? String(process.env.CLIENT_URL || '*').split(',').map((s) => s.trim()).filter(Boolean)
    : '*';
  const corsOptions = {
    origin: corsOrigins,
    credentials: true
  };
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req, res) => {
    const runtime = process.env.CF_WORKERS
      ? 'cloudflare-workers'
      : (config.databaseUrl ? 'postgres' : 'sqlite');
    res.json({ ok: true, database: config.databaseUrl ? 'postgres' : 'sqlite', runtime });
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/features', featureRoutes);
  app.use('/api/feed', feedRoutes);

  // Forward unhandled async errors to the error middleware.
  app.use((err, req, res, next) => {
    console.error('[express error]', err?.message || err);
    if (res.headersSent) return next(err);
    res.status(500).json({ error: err?.message || 'Internal server error' });
  });

  return app;
}

// Export the app factory for alternate runtimes (Cloudflare Workers).
module.exports.createApp = createApp;

// Export for serverless (Vercel) - initialize on first call.
let appInstance = null;
let initPromise = null;

module.exports = async (req, res) => {
  if (!appInstance) {
    if (!initPromise) {
      initPromise = createApp().then(app => {
        appInstance = app;
        return app;
      });
    }
    await initPromise;
  }
  return appInstance(req, res);
};
module.exports.createApp = createApp;

// If running directly (not serverless), start normally. Cron jobs only run
// in long-lived Node processes; Vercel uses Vercel Cron and Cloudflare uses
// Cron Triggers (workers/index.js scheduled handler).
if (require.main === module) {
  process.on('unhandledRejection', (reason) => {
    console.error('[unhandledRejection]', reason);
  });
  createApp().then((app) => {
    if (process.env.NODE_ENV !== 'test') startScheduledJobs();
    app.listen(config.port, () => console.log(`API listening on http://localhost:${config.port}`));
  }).catch((e) => {
    console.error('[startup] Failed to initialise:', e.message);
    console.error('[startup] If DATABASE_URL points to Neon, verify the pooled connection string and that sslmode=require is allowed.');
    process.exit(1);
  });
}

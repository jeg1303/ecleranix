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

async function main() {
  // Prevent unhandled promise rejections from crashing the process.
  process.on('unhandledRejection', (reason) => {
    console.error('[unhandledRejection]', reason);
  });

  await init(); // SQLite locally, PostgreSQL (Neon) when DATABASE_URL is set

  const app = express();

  // CORS - allow all origins in development, specific origin in production
  const corsOptions = {
    origin: process.env.NODE_ENV === 'production' 
      ? (process.env.CLIENT_URL || '*')
      : '*',
    credentials: true
  };
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, database: config.databaseUrl ? 'postgres' : 'sqlite' });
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

  // Only start server and cron in non-test, non-serverless mode
  if (process.env.NODE_ENV !== 'test' && require.main === module) {
    startScheduledJobs();
    app.listen(config.port, () => console.log(`API listening on http://localhost:${config.port}`));
  }

  return app;
}

// Export for serverless (Vercel) - initialize on first call
let appInstance = null;
let initPromise = null;

module.exports = async (req, res) => {
  if (!appInstance) {
    if (!initPromise) {
      initPromise = main().then(app => {
        appInstance = app;
        return app;
      });
    }
    await initPromise;
  }
  return appInstance(req, res);
};

// If running directly (not serverless), start normally
if (require.main === module) {
  main().catch((e) => {
    console.error('[startup] Failed to initialise:', e.message);
    console.error('[startup] If DATABASE_URL points to Neon, verify the pooled connection string and that sslmode=require is allowed.');
    process.exit(1);
  });
}

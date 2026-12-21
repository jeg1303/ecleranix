// Vercel serverless entry point.
// Every request to /api/* lands here; the handler lazily boots the Express app.
module.exports = require('../server/src/index.js');

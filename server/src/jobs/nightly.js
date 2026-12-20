const cron = require('node-cron');
const config = require('../config');
const { runEngine } = require('../services/engine');

function startScheduledJobs() {
  // Nightly absence marking + warning ladder.
  cron.schedule(config.engineCron, () => {
    console.log(`[cron] Running rules engine (${config.engineCron})`);
    const result = runEngine();
    console.log('[cron] Engine finished:', result);
  });
  // End-of-day reminder for employees that haven't submitted today's report.
  cron.schedule(config.reminderCron, () => {
    console.log(`[cron] Running reminder sweep (${config.reminderCron})`);
    const result = runEngine();
    console.log('[cron] Reminders recorded:', result.reminders);
  });
  console.log(`Scheduled jobs armed: engine "${config.engineCron}", reminders "${config.reminderCron}"`);
}

module.exports = { startScheduledJobs };

/**
 * Netlify Scheduled Function — end-of-day reminder sweep.
 *   schedule: 30 17 * * * (UTC) — records missing-report reminders for today.
 * Equivalent of local node-cron REMINDER_CRON and the Cloudflare Trigger of
 * the same schedule.
 */

import { runEngineCore, logEngineResult } from './_engine-core.mjs';

export const config = { schedule: '30 17 * * *' };

export default async function reminderHandler() {
  try {
    const result = await runEngineCore();
    logEngineResult('reminder', { reminders: result?.reminders });
    return new Response('reminder ok', { status: 200 });
  } catch (err) {
    console.error('[netlify cron:reminder] failed:', err?.message || err);
    return new Response('reminder failed', { status: 500 });
  }
}

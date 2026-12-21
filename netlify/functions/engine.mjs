/**
 * Netlify Scheduled Function — nightly rules engine.
 *   schedule: 0 2 * * * (UTC) — marks absences, advances the warning ladder.
 * Equivalent of local node-cron ENGINE_CRON and Cloudflare Cron Trigger of
 * the same schedule.
 */

import { runEngineCore, logEngineResult } from './_engine-core.mjs';

export const config = { schedule: '0 2 * * *' };

export default async function engineHandler() {
  try {
    const result = await runEngineCore();
    logEngineResult('engine', result);
    return new Response('engine ok', { status: 200 });
  } catch (err) {
    console.error('[netlify cron:engine] failed:', err?.message || err);
    return new Response('engine failed', { status: 500 });
  }
}

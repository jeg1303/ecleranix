import api from './api.js';

const KEY = 'wrp_queue';

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
}

function write(queue) {
  localStorage.setItem(KEY, JSON.stringify(queue));
}

export function queueReport(payload) {
  const queue = read();
  // One report per day: replace any queued entry for the same date.
  const filtered = queue.filter((e) => e.payload.date !== payload.date);
  filtered.push({ id: `${Date.now()}`, queuedAt: new Date().toISOString(), payload });
  write(filtered);
  return filtered.length;
}

export function pendingReports() {
  return read();
}

export function clearQueue() {
  write([]);
}

/** Attempts to sync every queued report; removes entries that succeed. */
export async function flushQueue() {
  const queue = read();
  if (!queue.length || !navigator.onLine) return { synced: 0, remaining: queue.length };
  const remaining = [];
  let synced = 0;
  for (const entry of queue) {
    try {
      await api.post('/reports', entry.payload);
      synced++;
    } catch (err) {
      const status = err.response && err.response.status;
      // Validation failures (e.g. a stale queued date) are dropped, network
      // errors are kept for the next reconnect.
      if (!(status >= 400 && status < 500)) remaining.push(entry);
    }
  }
  write(remaining);
  return { synced, remaining: remaining.length };
}

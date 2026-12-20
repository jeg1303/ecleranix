const { q, run } = require('../db');
const { DEFAULT_SETTINGS } = require('./rules');

function weeklyOffsSet(value) {
  const arr = Array.isArray(value) ? value : String(value || '').split(',');
  const offs = new Set();
  const names = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  for (const v of arr) {
    const key = String(v).trim().toLowerCase();
    const n = names[key] !== undefined ? names[key] : Number(key);
    if (Number.isInteger(n) && n >= 0 && n <= 6) offs.add(n);
  }
  return offs;
}

async function getSettings() {
  const rows = await q('SELECT key, value FROM settings');
  const merged = { ...DEFAULT_SETTINGS };
  for (const r of rows) merged[r.key] = r.value;
  merged.grace_minutes = Number(merged.grace_minutes);
  merged.weekly_offs = [...weeklyOffsSet(merged.weekly_offs)].sort();
  return merged;
}

async function saveSettings(patch) {
  const pairs = [
    ['office_start', patch.office_start],
    ['office_end', patch.office_end],
    ['grace_minutes', patch.grace_minutes],
    ['weekly_offs', Array.isArray(patch.weekly_offs) ? patch.weekly_offs.join(',') : patch.weekly_offs],
  ];
  for (const [key, value] of pairs) {
    if (value === undefined) continue;
    await run('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, String(value)]);
  }
  return getSettings();
}

module.exports = { getSettings, saveSettings, weeklyOffsSet };

const { q, one, run } = require('../db');
const dates = require('../utils/dates');
const config = require('../config');
const { isWorkingDay, classifyDay, warningLevelFor } = require('./rules');
const { getSettings, weeklyOffsSet } = require('./settingsService');

/**
 * Nightly rules engine: mark absences for past working days without a report
 * (holidays and weekly offs excluded), maintain the warning ladder, and record
 * reminders for today's missing reports. Idempotent; never judges days before
 * an employee existed or before the earliest report in the system.
 */
async function runEngine() {
  const today = dates.todayYmd();
  const yesterday = dates.addDays(today, -1);
  const settings = await getSettings();
  const holidays = new Set((await q('SELECT date FROM holidays')).map((r) => r.date));
  const offs = weeklyOffsSet(settings.weekly_offs);
  const lookbackStart = dates.addDays(today, -config.engineLookbackDays);
  const earliestReport = (await one('SELECT MIN(date) AS d FROM reports')).d;

  const employees = await q("SELECT * FROM users WHERE role = 'employee'");
  const results = { markedAbsent: 0, warnings: 0, reminders: 0 };

  for (const emp of employees) {
    if (!emp.active) continue;
    let start = lookbackStart;
    if (earliestReport && earliestReport > start) start = earliestReport;
    const created = String(emp.created_at || '').slice(0, 10);
    if (created > start) start = created;

    for (const day of dates.eachDay(start, yesterday)) {
      if (!isWorkingDay(day, holidays, offs)) continue;
      const report = await one('SELECT id FROM reports WHERE user_id = ? AND date = ?', [emp.id, day]);
      const state = classifyDay(day, { hasReport: !!report, isHoliday: false });
      if (state === 'reported' || state === 'holiday') continue;
      results.markedAbsent++;
      const count = await one('SELECT COUNT(*) AS c FROM warnings WHERE user_id = ?', [emp.id]);
      const level = warningLevelFor(count.c + 1);
      const inserted = await run('INSERT INTO warnings (user_id, date, level) VALUES (?,?,?) ON CONFLICT (user_id, date) DO NOTHING', [emp.id, day, level]);
      if (inserted.changes > 0) {
        results.warnings++;
        if (level === 'escalated') console.log(`[engine] ESCALATED to admin: ${emp.email} missed report on ${day}`);
      }
    }
    if (isWorkingDay(today, holidays, offs) && !(await one('SELECT id FROM reports WHERE user_id = ? AND date = ?', [emp.id, today]))) {
      const inserted = await run('INSERT INTO reminders (user_id, date) VALUES (?,?) ON CONFLICT (user_id, date) DO NOTHING', [emp.id, today]);
      if (inserted.changes > 0) {
        results.reminders++;
        console.log(`[reminder] ${emp.email}: today's work report is not submitted yet.`);
      }
    }
  }
  return results;
}

module.exports = { runEngine };

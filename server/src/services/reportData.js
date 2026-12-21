/**
 * Canonical report data service.
 * Performance fix: replaced the N+1 per-day reportItems() calls with a single
 * batched join so the total queries for a period are:
 *   - 1 settings read
 *   - 1 holidays read
 *   - per employee: 1 reports query + 1 work_items query + 1 warnings query
 * (previously: 1 work_items query per reported day × employees × days)
 */
const { q } = require('../db');
const dates = require('../utils/dates');
const { isWorkingDay, classifyDay, dateDisplay, timeDisplay, round2 } = require('./rules');
const { getSettings, weeklyOffsSet } = require('./settingsService');

function periodRange(type, ref) {
  if (type === 'day') return [ref, ref];
  if (type === 'week') {
    const start = dates.weekStart(ref);
    return [start, dates.addDays(start, 6)];
  }
  return [dates.monthStart(ref), dates.monthEnd(ref)];
}

function employeeTotals(days, warnings) {
  const reported = days.filter((d) => d.items);
  return {
    workingDays: days.length,
    present:    days.filter((d) => d.status === 'Present').length,
    late:       days.filter((d) => d.status === 'Late').length,
    absent:     days.filter((d) => d.status === 'Absent').length,
    wfh:        days.filter((d) => d.status === 'WFH').length,
    extraDays:  days.filter((d) => d.status === 'Extra Hours').length,
    permission: 0, // no permission statuses exist yet; keeps export lines numeric
    totalHours: round2(reported.reduce((s, d) => s + (d.totalHours || 0), 0)),
    extraHours: round2(reported.reduce((s, d) => s + (d.extraHours || 0), 0)),
    wfhHours:   round2(reported.reduce((s, d) => s + (d.wfhHours || 0), 0)),
    earlyLogouts: days.filter((d) => d.earlyLogout).length,
    warnings:   warnings.length,
  };
}

async function buildPeriodData({ userIds = null, start, end }) {
  const settings = await getSettings();
  const holidays = new Set((await q('SELECT date FROM holidays')).map((r) => r.date));
  const offs = weeklyOffsSet(settings.weekly_offs);
  const today = dates.todayYmd();
  const cappedEnd = end > today ? today : end;

  let users;
  if (userIds && userIds.length) {
    const placeholders = userIds.map(() => '?').join(',');
    users = await q(
      `SELECT * FROM users WHERE role = 'employee' AND id IN (${placeholders}) ORDER BY name`,
      userIds
    );
  } else {
    users = await q("SELECT * FROM users WHERE role = 'employee' ORDER BY name");
  }

  const employees = [];
  for (const u of users) {
    // Batch: all reports for this employee in the range.
    const reports = await q(
      'SELECT * FROM reports WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date',
      [u.id, start, cappedEnd]
    );

    // Batch: all work items for all those reports in a single query.
    const reportIds = reports.map((r) => r.id);
    let allItems = [];
    if (reportIds.length) {
      allItems = await q(
        `SELECT report_id, type, text, position FROM work_items
         WHERE report_id IN (${reportIds.map(() => '?').join(',')})
         ORDER BY report_id, position`,
        reportIds
      );
    }
    const itemsByReport = {};
    for (const it of allItems) {
      (itemsByReport[it.report_id] = itemsByReport[it.report_id] || []).push(it);
    }

    const warnings = await q(
      'SELECT date, level, created_at FROM warnings WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date',
      [u.id, start, cappedEnd]
    );

    const created = String(u.created_at || '').slice(0, 10);
    const dayStart = start > created ? start : created;

    const days = dates
      .eachDay(dayStart, cappedEnd)
      .filter((d) => isWorkingDay(d, holidays, offs))
      .map((d) => {
        const r = reports.find((x) => x.date === d);
        const state = classifyDay(d, { hasReport: !!r, isHoliday: false });
        const day = {
          date: d,
          dateDisplay: dateDisplay(d),
          status: state === 'reported' ? r.status : 'Absent',
        };
        if (r) {
          day.reportId   = r.id;
          day.login      = timeDisplay(r.login_time);
          day.logout     = timeDisplay(r.logout_time);
          day.wfh        = r.wfh_start && r.wfh_end
            ? `${timeDisplay(r.wfh_start)} to ${timeDisplay(r.wfh_end)}` : '';
          day.wfhHours   = round2(r.wfh_hours);
          day.totalHours = round2(r.total_hours);
          day.extraHours = round2(r.extra_hours);
          day.extraReason = r.extra_reason || '';
          day.earlyLogout = !!r.early_logout;
          day.workMode   = r.work_mode;
          day.items      = itemsByReport[r.id] || [];
          day.postedAt   = r.created_at;
        }
        return day;
      });

    employees.push({
      id: u.id, name: u.name, email: u.email, active: !!u.active,
      totals: employeeTotals(days, warnings),
      days, warnings,
    });
  }

  const team = employees.reduce(
    (acc, e) => ({
      employees:   acc.employees   + 1,
      workingDays: acc.workingDays + e.totals.workingDays,
      present:     acc.present     + e.totals.present,
      late:        acc.late        + e.totals.late,
      absent:      acc.absent      + e.totals.absent,
      wfh:         acc.wfh         + e.totals.wfh,
      extraDays:   acc.extraDays   + e.totals.extraDays,
      totalHours:  round2(acc.totalHours  + e.totals.totalHours),
      extraHours:  round2(acc.extraHours  + e.totals.extraHours),
      wfhHours:    round2(acc.wfhHours    + e.totals.wfhHours),
      warnings:    acc.warnings    + e.totals.warnings,
    }),
    { employees:0, workingDays:0, present:0, late:0, absent:0, wfh:0, extraDays:0,
      totalHours:0, extraHours:0, wfhHours:0, warnings:0 }
  );

  return { start, end: cappedEnd, settings, employees, team };
}

function buildWorkItemRows(data) {
  const rows = [['Employee','Date','Item type','Text','Login','Logout','WFH',
                 'Status','Total hours','Extra hours','Extra reason']];
  for (const emp of data.employees) {
    for (const day of emp.days) {
      for (const item of day.items || []) {
        rows.push([emp.name, day.dateDisplay, item.type, item.text,
                   day.login||'', day.logout||'', day.wfh||'',
                   day.status, day.totalHours??'', day.extraHours??'',
                   day.extraReason||'']);
      }
    }
  }
  return rows;
}

// Kept for backward compat with any old direct import.
async function reportItems(reportId) {
  return q('SELECT type, text FROM work_items WHERE report_id = ? ORDER BY position', [reportId]);
}

module.exports = { periodRange, buildPeriodData, buildWorkItemRows, reportItems };

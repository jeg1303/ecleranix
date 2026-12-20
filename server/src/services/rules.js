/**
 * Pure rules/timing engine. Every function takes a settings object
 * { office_start, office_end, grace_minutes, weekly_offs } where weekly_offs
 * is a Set of weekday numbers (0=Sun .. 6=Sat).
 */
const DEFAULT_SETTINGS = {
  office_start: '09:00',
  office_end: '18:30',
  grace_minutes: 10,
  weekly_offs: [0, 6],
};

function toMinutes(t) {
  if (!t) return null;
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + (m || 0);
}

function diffHours(a, b) {
  let mins = toMinutes(b) - toMinutes(a);
  if (mins < 0) mins += 24 * 60;
  return Math.round((mins / 60) * 100) / 100;
}

const round2 = (n) => Math.round(n * 100) / 100;

function standardHours(S) {
  return diffHours(S.office_start, S.office_end);
}

/** Extra hours = logout past the office end plus all WFH hours. */
function extraHours({ logout_time, wfh_hours = 0 }, S) {
  const end = toMinutes(S.office_end);
  const out = toMinutes(logout_time);
  let pastEnd = 0;
  if (out !== null && out > end) pastEnd = (out - end) / 60;
  return round2(pastEnd + (Number(wfh_hours) || 0));
}

function computeTotals({ login_time, logout_time, wfh_start, wfh_end }, S = DEFAULT_SETTINGS) {
  const office_hours = login_time && logout_time ? diffHours(login_time, logout_time) : 0;
  const wfh_hours = wfh_start && wfh_end ? diffHours(wfh_start, wfh_end) : 0;
  return {
    office_hours: round2(office_hours),
    wfh_hours: round2(wfh_hours),
    total_hours: round2(office_hours + wfh_hours),
    extra_hours: extraHours({ logout_time, wfh_hours }, S),
    standard_hours: standardHours(S),
  };
}

function isLateLogin(login_time, S = DEFAULT_SETTINGS) {
  if (!login_time) return false;
  return toMinutes(login_time) > toMinutes(S.office_start) + Number(S.grace_minutes);
}

function isEarlyLogout(logout_time, S = DEFAULT_SETTINGS) {
  if (!logout_time) return false;
  return toMinutes(logout_time) < toMinutes(S.office_end);
}

/**
 * Status precedence: Late > Extra Hours > WFH > Present. Absent is derived by
 * the nightly engine for working days without a report.
 */
function statusFor({ reported, late, extra_hours, wfh }) {
  if (!reported) return 'Absent';
  if (late) return 'Late';
  if ((Number(extra_hours) || 0) > 0) return 'Extra Hours';
  if (wfh) return 'WFH';
  return 'Present';
}

/** Day classification: reported > holiday > absent (weekends/offs skip earlier). */
function classifyDay(dateStr, { hasReport, isHoliday }) {
  if (hasReport) return 'reported';
  if (isHoliday) return 'holiday';
  return 'absent';
}

/** 1st miss -> Warning, 2nd -> Final Warning, 3rd+ -> escalated to admin. */
function warningLevelFor(missCount) {
  if (missCount >= 3) return 'escalated';
  if (missCount === 2) return 'final_warning';
  if (missCount === 1) return 'warning';
  return null;
}

const { isWeekend } = require('../utils/dates');
function isWorkingDay(dateStr, holidays, weeklyOffs) {
  const day = new Date(`${dateStr}T00:00:00`).getDay();
  if (weeklyOffs && weeklyOffs.size ? weeklyOffs.has(day) : false) return false;
  if (!weeklyOffs && isWeekend(dateStr)) return false;
  return !holidays.has(dateStr);
}

// Display helpers shared by every exporter (report layout format).
function dateDisplay(ymdStr) {
  const [y, m, d] = ymdStr.split('-');
  return `${d}/${m}/${y}`;
}

function timeDisplay(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 || 12;
  const hourText = h < 20 ? String(h12).padStart(2, '0') : String(h12);
  return `${hourText}:${String(m).padStart(2, '0')} ${suffix}`;
}

module.exports = {
  DEFAULT_SETTINGS,
  toMinutes,
  diffHours,
  round2,
  standardHours,
  extraHours,
  computeTotals,
  isLateLogin,
  isEarlyLogout,
  statusFor,
  classifyDay,
  warningLevelFor,
  isWorkingDay,
  dateDisplay,
  timeDisplay,
};

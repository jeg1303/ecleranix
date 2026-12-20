const config = require('../config');

function toMinutes(t) {
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + (m || 0);
}

function diffHours(login, logout) {
  let mins = toMinutes(logout) - toMinutes(login);
  if (mins < 0) mins += 24 * 60; // overnight shift support
  return Math.round((mins / 60) * 100) / 100;
}

function isLateLogin(loginTime) {
  return !!loginTime && toMinutes(loginTime) > toMinutes(config.lateAfter);
}

function isEarlyLogout(logoutTime) {
  return !!logoutTime && toMinutes(logoutTime) < toMinutes(config.earlyBefore);
}

/**
 * Computes total hours, overtime and rule flags for one daily report.
 * - Standard day = config.standardHours (8). Anything beyond is overtime.
 * - If logout is missing, hours fall back to the sum of task hours and the
 *   report is flagged missing_logout.
 */
function computeReportMetrics({ login_time, logout_time, tasks = [] }) {
  const flags = {
    late_login: login_time && isLateLogin(login_time) ? 1 : 0,
    early_logout: logout_time && isEarlyLogout(logout_time) ? 1 : 0,
    missing_logout: !logout_time ? 1 : 0,
  };

  let total = 0;
  if (login_time && logout_time) {
    total = diffHours(login_time, logout_time);
  } else if (!logout_time) {
    total = tasks.reduce((s, t) => s + (Number(t.hours) || 0), 0);
    total = Math.round(total * 100) / 100;
  }

  const overtime = Math.max(0, Math.round((total - config.standardHours) * 100) / 100);
  return {
    total_hours: total,
    overtime_hours: overtime,
    late_login: flags.late_login,
    early_logout: flags.early_logout,
    missing_logout: flags.missing_logout,
  };
}

module.exports = { toMinutes, diffHours, isLateLogin, isEarlyLogout, computeReportMetrics };

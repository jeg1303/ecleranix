/**
 * Team Work Feed  –  GET /api/feed/today
 *
 * Returns all submitted reports for a given date from every active employee,
 * ordered by submission time (newest first). Supports date history navigation.
 * Single query with a join so it is O(1) round-trips regardless of team size.
 *
 * Access: any authenticated user (admin OR employee).
 * Query params: ?date=YYYY-MM-DD (defaults to today)
 */
const express = require('express');
const { q } = require('../db');
const { auth } = require('../middleware/auth');
const { timeDisplay, dateDisplay } = require('../services/rules');
const { round2 } = require('../services/rules');
const dates = require('../utils/dates');

const router = express.Router();
const aw = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

router.get('/today', auth, aw(async (req, res) => {
  const date = DATE_RE.test(req.query.date || '') ? req.query.date : dates.todayYmd();

  // All reports for the date with employee name in a single join.
  const reports = await q(
    `SELECT r.id, r.user_id, r.date, r.login_time, r.logout_time,
            r.wfh_start, r.wfh_end, r.work_mode, r.status,
            r.total_hours, r.extra_hours, r.extra_reason, r.early_logout,
            r.created_at, r.updated_at,
            u.name AS author_name
     FROM reports r
     JOIN users u ON u.id = r.user_id
     WHERE r.date = ? AND u.active = 1
     ORDER BY r.created_at DESC`,
    [date]
  );

  if (!reports.length) {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ date, posts: [], notSubmitted: await pendingNames(date), hasMore: await hasEarlierReports(date) });
  }

  const reportIds = reports.map((r) => r.id);
  const allItems = await q(
    `SELECT report_id, type, text, position
     FROM work_items
     WHERE report_id IN (${reportIds.map(() => '?').join(',')})
     ORDER BY report_id, position`,
    reportIds
  );
  const itemsByReport = {};
  for (const it of allItems) {
    (itemsByReport[it.report_id] = itemsByReport[it.report_id] || []).push(it);
  }

  const posts = reports.map((r) => ({
    id:          r.id,
    userId:      r.user_id,
    authorName:  r.author_name,
    date:        r.date,
    dateDisplay: dateDisplay(r.date),
    login:       timeDisplay(r.login_time),
    logout:      timeDisplay(r.logout_time),
    wfh:         r.wfh_start && r.wfh_end
                   ? `${timeDisplay(r.wfh_start)} to ${timeDisplay(r.wfh_end)}` : '',
    workMode:    r.work_mode,
    status:      r.status,
    totalHours:  round2(r.total_hours),
    extraHours:  round2(r.extra_hours),
    extraReason: r.extra_reason || '',
    earlyLogout: !!r.early_logout,
    postedAt:    r.created_at,       // Original post timestamp
    updatedAt:   r.updated_at,       // Last update timestamp
    isEdited:    r.created_at !== r.updated_at,  // Was edited after posting
    items:       itemsByReport[r.id] || [],
  }));

  // Who from the active employee list has NOT submitted yet.
  const submitted = new Set(reports.map((r) => r.user_id));
  const notSubmitted = await pendingNames(date, submitted);

  // Check if there are reports before this date for history navigation
  const hasMore = await hasEarlierReports(date);

  res.setHeader('Cache-Control', 'no-store');
  res.json({ date, posts, notSubmitted, hasMore });
}));

/** Returns active employees who haven't submitted for the given date. */
async function pendingNames(date, submitted) {
  const all = await q("SELECT id, name FROM users WHERE role = 'employee' AND active = 1");
  return all
    .filter((u) => !submitted || !submitted.has(u.id))
    .map((u) => u.name);
}

/** Check if there are any reports before the given date for history navigation */
async function hasEarlierReports(date) {
  const result = await q('SELECT COUNT(*) as count FROM reports WHERE date < ? LIMIT 1', [date]);
  return result[0].count > 0;
}

module.exports = router;

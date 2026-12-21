/**
 * Feature endpoints:
 *   - GET  /api/features/comments/:reportId   employee/admin: get comments on a report
 *   - POST /api/features/comments/:reportId   admin: add or update review comment
 *   - GET  /api/features/edits/:reportId      admin: edit history for a report
 *   - POST /api/features/admin/logout-fix/:reportId   admin: fill missing logout
 *   - GET  /api/features/team-summary/:date   admin: daily team summary
 *   - POST /api/features/team-summary/:date   admin: regenerate/save team summary
 */
const express = require('express');
const { q, one, run, auditLog } = require('../db');
const { auth, requireRole } = require('../middleware/auth');
const { buildPeriodData } = require('../services/reportData');
const { timeDisplay, dateDisplay } = require('../services/rules');
const dates = require('../utils/dates');

const router = express.Router();
const aw = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// ─── Report comments (admin reviews) ────────────────────────────────────────

router.get('/comments/:reportId', auth, aw(async (req, res) => {
  const report = await one('SELECT * FROM reports WHERE id = ?', [req.params.reportId]);
  if (!report) return res.status(404).json({ error: 'Report not found' });
  if (req.user.role !== 'admin' && report.user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const comments = await q(
    `SELECT rc.*, u.name AS admin_name
     FROM report_comments rc
     JOIN users u ON u.id = rc.admin_id
     WHERE rc.report_id = ?
     ORDER BY rc.created_at DESC`,
    [req.params.reportId]
  );
  res.json({ comments });
}));

router.post('/comments/:reportId', auth, requireRole('admin'), aw(async (req, res) => {
  const report = await one('SELECT * FROM reports WHERE id = ?', [req.params.reportId]);
  if (!report) return res.status(404).json({ error: 'Report not found' });
  const { status = 'reviewed', comment = '' } = req.body || {};
  const existing = await one('SELECT * FROM report_comments WHERE report_id = ? AND admin_id = ?', [report.id, req.user.id]);
  if (existing) {
    await run(
      'UPDATE report_comments SET status = ?, comment = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [status, String(comment).slice(0, 2000), existing.id]
    );
    await auditLog(req.user, 'report.comment_update', 'report_comments', existing.id, { status: existing.status }, { status });
  } else {
    const info = await run(
      'INSERT INTO report_comments (report_id, admin_id, status, comment) VALUES (?,?,?,?)',
      [report.id, req.user.id, status, String(comment).slice(0, 2000)]
    );
    await auditLog(req.user, 'report.comment_create', 'report_comments', info.lastInsertRowid, null, { status, report_id: report.id });
  }
  res.json({ ok: true });
}));

// ─── Edit history ────────────────────────────────────────────────────────────

router.get('/edits/:reportId', auth, requireRole('admin'), aw(async (req, res) => {
  const edits = await q(
    `SELECT re.*, u.name AS editor_name
     FROM report_edits re
     JOIN users u ON u.id = re.editor_id
     WHERE re.report_id = ?
     ORDER BY re.changed_at DESC`,
    [req.params.reportId]
  );
  res.json({ edits });
}));

// ─── Admin logout fix ────────────────────────────────────────────────────────

router.post('/admin/logout-fix/:reportId', auth, requireRole('admin'), aw(async (req, res) => {
  const report = await one('SELECT * FROM reports WHERE id = ?', [req.params.reportId]);
  if (!report) return res.status(404).json({ error: 'Report not found' });
  if (report.logout_time) return res.status(400).json({ error: 'Report already has a logout time' });
  const { logout_time } = req.body || {};
  if (!logout_time || !/^\d{2}:\d{2}$/.test(logout_time)) {
    return res.status(400).json({ error: 'Valid logout_time (HH:MM) required' });
  }
  await run('UPDATE reports SET logout_time = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [logout_time, report.id]);
  await run(
    'INSERT INTO report_edits (report_id, editor_id, editor_role, late_edit, diff_json) VALUES (?,?,?,1,?)',
    [report.id, req.user.id, 'admin', JSON.stringify({ field: 'logout_time', old: null, new: logout_time })]
  );
  await auditLog(req.user, 'report.logout_fix', 'reports', report.id, { logout_time: null }, { logout_time });
  res.json({ ok: true });
}));

// ─── Team summary (admin-generated daily digest) ─────────────────────────────

router.get('/team-summary/:date', auth, requireRole('admin'), aw(async (req, res) => {
  const { date } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'Invalid date format' });
  const cached = await one('SELECT * FROM team_summaries WHERE date = ?', [date]);
  if (cached) return res.json({ summary: cached.summary_md, cached: true });
  const summary = await generateDailySummary(date);
  res.json({ summary, cached: false });
}));

router.post('/team-summary/:date', auth, requireRole('admin'), aw(async (req, res) => {
  const { date } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'Invalid date format' });
  const summary = await generateDailySummary(date);
  await run(
    'INSERT INTO team_summaries (date, summary_md) VALUES (?,?) ON CONFLICT (date) DO UPDATE SET summary_md = excluded.summary_md',
    [date, summary]
  );
  await auditLog(req.user, 'team_summary.generate', 'team_summaries', null, null, { date });
  res.json({ summary });
}));

async function generateDailySummary(date) {
  const data = await buildPeriodData({ start: date, end: date });
  if (!data.reports.length) return 'No reports submitted for this date.';
  const lines = [`📅 Daily Team Summary – ${dateDisplay(date)}`, ''];
  data.reports.forEach((r) => {
    lines.push(`👤 ${r.name} · ${r.status} · ${r.login} to ${r.logout || '-'} · ${r.total_hours}h`);
    r.items.forEach((it) => {
      if (it.type === 'heading') lines.push(`  🔹 ${it.text}`);
      else lines.push(`    • ${it.text}`);
    });
    lines.push('');
  });
  return lines.join('\n');
}

module.exports = router;

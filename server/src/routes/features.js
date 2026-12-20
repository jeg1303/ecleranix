/**
 * Feature endpoints:
 *   - GET  /api/features/templates            employee: list own + global templates
 *   - POST /api/features/templates            employee: save a template
 *   - DELETE /api/features/templates/:id      employee: delete own template
 *   - GET  /api/features/comments/:reportId   employee/admin: get comments on a report
 *   - POST /api/features/comments/:reportId   admin: add or update review comment
 *   - GET  /api/features/edits/:reportId      admin: edit history for a report
 *   - GET  /api/features/admin/comments       admin: all comments pending review
 *   - POST /api/features/admin/logout-fix/:reportId   admin: fill missing logout
 *   - GET  /api/features/team-summary/:date   admin: daily team summary
 *   - POST /api/features/team-summary/:date   admin: regenerate/save team summary
 *   - GET  /api/features/admin/templates      admin: manage global templates
 *   - POST /api/features/admin/templates      admin: create global template
 *   - DELETE /api/features/admin/templates/:id admin: delete global template
 */
const express = require('express');
const { q, one, run, auditLog } = require('../db');
const { auth, requireRole } = require('../middleware/auth');
const { buildPeriodData } = require('../services/reportData');
const { timeDisplay, dateDisplay } = require('../services/rules');
const dates = require('../utils/dates');

const router = express.Router();
const aw = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// ─── Report templates ────────────────────────────────────────────────────────

router.get('/templates', auth, aw(async (req, res) => {
  const rows = await q(
    'SELECT * FROM report_templates WHERE user_id = ? OR user_id IS NULL ORDER BY name',
    [req.user.id]
  );
  res.json({ templates: rows });
}));

router.post('/templates', auth, aw(async (req, res) => {
  const { name, content } = req.body || {};
  if (!name || !content) return res.status(400).json({ error: 'name and content are required' });
  const info = await run(
    'INSERT INTO report_templates (user_id, name, content) VALUES (?,?,?)',
    [req.user.id, String(name).trim().slice(0, 100), String(content).slice(0, 2000)]
  );
  res.status(201).json({ id: info.lastInsertRowid });
}));

router.delete('/templates/:id', auth, aw(async (req, res) => {
  const tpl = await one('SELECT * FROM report_templates WHERE id = ?', [req.params.id]);
  if (!tpl) return res.status(404).json({ error: 'Template not found' });
  if (tpl.user_id !== null && tpl.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Not your template' });
  }
  await run('DELETE FROM report_templates WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

// Admin global templates
router.get('/admin/templates', auth, requireRole('admin'), aw(async (req, res) => {
  const rows = await q("SELECT * FROM report_templates WHERE user_id IS NULL ORDER BY name");
  res.json({ templates: rows });
}));

router.post('/admin/templates', auth, requireRole('admin'), aw(async (req, res) => {
  const { name, content } = req.body || {};
  if (!name || !content) return res.status(400).json({ error: 'name and content are required' });
  const info = await run(
    'INSERT INTO report_templates (user_id, name, content) VALUES (NULL,?,?)',
    [String(name).trim().slice(0, 100), String(content).slice(0, 2000)]
  );
  await auditLog(req.user, 'template.create_global', 'report_templates', info.lastInsertRowid, null, { name });
  res.status(201).json({ id: info.lastInsertRowid });
}));

// ─── Report comments (admin reviews) ────────────────────────────────────────

router.get('/comments/:reportId', auth, aw(async (req, res) => {
  const report = await one('SELECT * FROM reports WHERE id = ?', [req.params.reportId]);
  if (!report) return res.status(404).json({ error: 'Report not found' });
  if (req.user.role !== 'admin' && report.user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const comments = await q(
    `SELECT rc.*, u.name AS admin_name
     FROM report_comments rc JOIN users u ON u.id = rc.admin_id
     WHERE rc.report_id = ? ORDER BY rc.created_at DESC`,
    [req.params.reportId]
  );
  res.json({ comments });
}));

router.post('/comments/:reportId', auth, requireRole('admin'), aw(async (req, res) => {
  const { status = 'reviewed', comment = '' } = req.body || {};
  if (!['reviewed', 'needs_revision', 'approved'].includes(status)) {
    return res.status(400).json({ error: 'status must be reviewed, needs_revision or approved' });
  }
  const report = await one('SELECT id FROM reports WHERE id = ?', [req.params.reportId]);
  if (!report) return res.status(404).json({ error: 'Report not found' });
  const existing = await one(
    'SELECT id FROM report_comments WHERE report_id = ? AND admin_id = ?',
    [req.params.reportId, req.user.id]
  );
  if (existing) {
    await run(
      'UPDATE report_comments SET status=?, comment=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
      [status, String(comment).slice(0, 1000), existing.id]
    );
    res.json({ ok: true, id: existing.id });
  } else {
    const info = await run(
      'INSERT INTO report_comments (report_id, admin_id, status, comment) VALUES (?,?,?,?)',
      [req.params.reportId, req.user.id, status, String(comment).slice(0, 1000)]
    );
    await auditLog(req.user, 'comment.create', 'report_comments', info.lastInsertRowid, null,
      { report_id: req.params.reportId, status });
    res.status(201).json({ ok: true, id: info.lastInsertRowid });
  }
}));

// All pending / recent comments for admin review queue
router.get('/admin/comments', auth, requireRole('admin'), aw(async (req, res) => {
  const rows = await q(
    `SELECT rc.*, r.date, r.user_id, u.name AS employee_name, a.name AS admin_name
     FROM report_comments rc
     JOIN reports r ON r.id = rc.report_id
     JOIN users u ON u.id = r.user_id
     JOIN users a ON a.id = rc.admin_id
     ORDER BY rc.updated_at DESC LIMIT 100`
  );
  res.json({ comments: rows });
}));

// ─── Edit history ────────────────────────────────────────────────────────────

router.get('/edits/:reportId', auth, requireRole('admin'), aw(async (req, res) => {
  const rows = await q(
    `SELECT re.*, u.name AS editor_name
     FROM report_edits re JOIN users u ON u.id = re.editor_id
     WHERE re.report_id = ? ORDER BY re.changed_at DESC`,
    [req.params.reportId]
  );
  res.json({ edits: rows });
}));

// Employee can see their own report's edit history
router.get('/my/edits/:reportId', auth, requireRole('employee'), aw(async (req, res) => {
  const report = await one('SELECT * FROM reports WHERE id = ? AND user_id = ?',
    [req.params.reportId, req.user.id]);
  if (!report) return res.status(404).json({ error: 'Report not found' });
  const rows = await q(
    `SELECT re.changed_at, re.late_edit, u.name AS editor_name, re.editor_role
     FROM report_edits re JOIN users u ON u.id = re.editor_id
     WHERE re.report_id = ? ORDER BY re.changed_at DESC`,
    [req.params.reportId]
  );
  res.json({ edits: rows });
}));

// ─── Admin logout fix ────────────────────────────────────────────────────────

router.post('/admin/logout-fix/:reportId', auth, requireRole('admin'), aw(async (req, res) => {
  const { logout_time, reason = '' } = req.body || {};
  if (!logout_time || !/^\d{2}:\d{2}$/.test(logout_time)) {
    return res.status(400).json({ error: 'logout_time must be HH:MM' });
  }
  const report = await one('SELECT * FROM reports WHERE id = ?', [req.params.reportId]);
  if (!report) return res.status(404).json({ error: 'Report not found' });
  await run(
    'UPDATE reports SET logout_time=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
    [logout_time, report.id]
  );
  // Record as a late admin edit
  await run(
    'INSERT INTO report_edits (report_id, editor_id, editor_role, late_edit, diff_json) VALUES (?,?,?,1,?)',
    [report.id, req.user.id, 'admin', JSON.stringify({ logout_time, reason })]
  );
  await auditLog(req.user, 'report.admin_logout_fix', 'reports', report.id,
    { logout_time: report.logout_time }, { logout_time, reason });
  res.json({ ok: true });
}));

// ─── Daily team summary ───────────────────────────────────────────────────────

function buildTeamSummaryText(date, data) {
  const lines = [`*Work Report — ${dateDisplay(date)}*`, ''];
  for (const emp of data.employees) {
    const day = emp.days.find((d) => d.date === date);
    if (!day || !day.items) {
      lines.push(`*${emp.name}* — not submitted`);
    } else {
      lines.push(`*${emp.name}* (${day.login || '-'} → ${day.logout || '-'}${day.wfh ? ' + WFH' : ''})`);
      let n = 0;
      for (const it of day.items) {
        if (it.type === 'heading') lines.push(`  _${it.text}_`);
        else if (it.type === 'numbered') lines.push(`  ${++n}. ${it.text}`);
        else lines.push(`  • ${it.text}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

router.get('/team-summary/:date', auth, requireRole('admin'), aw(async (req, res) => {
  const { date } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
  const existing = await one('SELECT * FROM team_summaries WHERE date = ?', [date]);
  if (existing) return res.json({ summary: existing.summary_md, cached: true, date });
  // Build on-the-fly
  const data = await buildPeriodData({ start: date, end: date });
  const summary_md = buildTeamSummaryText(date, data);
  res.json({ summary: summary_md, cached: false, date });
}));

router.post('/team-summary/:date', auth, requireRole('admin'), aw(async (req, res) => {
  const { date } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
  const data = await buildPeriodData({ start: date, end: date });
  const summary_md = buildTeamSummaryText(date, data);
  await run(
    'INSERT INTO team_summaries (date, summary_md) VALUES (?,?) ON CONFLICT (date) DO UPDATE SET summary_md = excluded.summary_md, created_at = CURRENT_TIMESTAMP',
    [date, summary_md]
  );
  await auditLog(req.user, 'team_summary.generate', 'team_summaries', null, null, { date });
  res.json({ ok: true, summary: summary_md, date });
}));

void timeDisplay;
module.exports = router;

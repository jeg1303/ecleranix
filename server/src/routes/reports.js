const express = require('express');
const { q, one, run, withTransaction, auditLog } = require('../db');
const { auth, requireRole } = require('../middleware/auth');
const { computeTotals, isLateLogin, isEarlyLogout, statusFor } = require('../services/rules');
const { getSettings } = require('../services/settingsService');
const { parseWorkItems } = require('../services/parser');
const { buildPeriodData, periodRange } = require('../services/reportData');
const { buildPdf } = require('../services/exporters/pdf');
const { buildDocx } = require('../services/exporters/docx');
const { buildPptx } = require('../services/exporters/pptx');
const { buildCsv, buildXlsx } = require('../services/exporters/sheets');
const dates = require('../utils/dates');

const router = express.Router();
const aw = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const EXT = {
  pdf: { mime: 'application/pdf' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  csv: { mime: 'text/csv' },
};

function slug(name) {
  return String(name).trim().replace(/\s+/g, '-');
}

async function sendDocument(res, data, format, nameBase) {
  const meta = EXT[format];
  if (!meta) throw new Error('Unsupported format');
  let buf;
  if (format === 'pdf') buf = await buildPdf(data);
  else if (format === 'docx') buf = await buildDocx(data);
  else if (format === 'pptx') buf = await buildPptx(data);
  else if (format === 'xlsx') buf = await buildXlsx(data);
  else buf = Buffer.from(buildCsv(data), 'utf8');
  res.setHeader('Content-Type', meta.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${nameBase}.${format}"`);
  res.send(buf);
}

async function withItems(report) {
  report.items = await q(
    'SELECT type, text, position FROM work_items WHERE report_id = ? ORDER BY position',
    [report.id]
  );
  return report;
}

// Timing defaults for the form prefill (admin-managed).
router.get('/defaults', auth, aw(async (req, res) => {
  const s = await getSettings();
  res.json({ defaults: { login_time: s.office_start, logout_time: s.office_end, office_start: s.office_start, office_end: s.office_end, grace_minutes: s.grace_minutes } });
}));

// ---------- Employee submit/edit ----------
router.post('/', auth, requireRole('employee'), aw(async (req, res) => {
  const { date, login_time, logout_time, wfh_start, wfh_end, extra_reason, work_mode, items: rawItems, work_text, wfh_text } = req.body || {};
  const items = Array.isArray(rawItems) && rawItems.length ? rawItems : parseWorkItems({ work_text, wfh_text });
  if (!DATE_RE.test(date || '')) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
  if (date !== dates.todayYmd()) return res.status(400).json({ error: 'Reports can only be created or edited for today, until midnight' });
  if (!TIME_RE.test(login_time || '')) return res.status(400).json({ error: 'login_time must be HH:MM (24h)' });
  if (!TIME_RE.test(logout_time || '')) return res.status(400).json({ error: 'logout_time must be HH:MM (24h)' });
  if ((wfh_start && !TIME_RE.test(wfh_start)) || (wfh_end && !TIME_RE.test(wfh_end)) || (!!wfh_start !== !!wfh_end)) {
    return res.status(400).json({ error: 'WFH start and end must both be HH:MM, or both empty' });
  }
  if (!items.length || items.some((i) => !['heading', 'numbered', 'bullet'].includes(i.type) || !String(i.text || '').trim())) {
    return res.status(400).json({ error: 'Add at least one work line before saving' });
  }

  const settings = await getSettings();
  const wfhMode = work_mode === 'WFH' || !!(wfh_start && wfh_end);
  const totals = computeTotals({ login_time, logout_time, wfh_start, wfh_end }, settings);
  const late = isLateLogin(login_time, settings);
  const earlyLogout = isEarlyLogout(logout_time, settings);
  const status = statusFor({ reported: true, late, extra_hours: totals.extra_hours, wfh: wfhMode });
  const userId = req.user.id;

  const existing = await one('SELECT * FROM reports WHERE user_id = ? AND date = ?', [userId, date]);
  const before = existing ? await withItems({ ...existing }) : null;

  const reportId = await withTransaction(async (client) => {
    let id;
    if (existing) {
      await run('DELETE FROM work_items WHERE report_id = ?', [existing.id], client);
      await run(
        'UPDATE reports SET login_time=?, logout_time=?, wfh_start=?, wfh_end=?, work_mode=?, status=?, office_hours=?, wfh_hours=?, total_hours=?, extra_hours=?, extra_reason=?, early_logout=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
        [login_time, logout_time, wfh_start || null, wfh_end || null, wfhMode ? 'WFH' : 'Office', status,
          totals.office_hours, totals.wfh_hours, totals.total_hours, totals.extra_hours,
          String(extra_reason || '').slice(0, 300), earlyLogout ? 1 : 0, existing.id],
        client
      );
      id = existing.id;
      // Record edit history; flag late edits (edited after the report date ended).
      const isLate = dates.todayYmd() > date ? 1 : 0;
      await run(
        'INSERT INTO report_edits (report_id, editor_id, editor_role, late_edit) VALUES (?,?,?,?)',
        [id, req.user.id, req.user.role, isLate],
        client
      );
    } else {
      const ins = await run(
        'INSERT INTO reports (user_id, date, login_time, logout_time, wfh_start, wfh_end, work_mode, status, office_hours, wfh_hours, total_hours, extra_hours, extra_reason, early_logout) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [userId, date, login_time, logout_time, wfh_start || null, wfh_end || null, wfhMode ? 'WFH' : 'Office', status,
          totals.office_hours, totals.wfh_hours, totals.total_hours, totals.extra_hours,
          String(extra_reason || '').slice(0, 300), earlyLogout ? 1 : 0],
        client
      );
      id = ins.lastInsertRowid;
    }
    for (let i = 0; i < items.length; i++) {
      await run('INSERT INTO work_items (report_id, position, type, text) VALUES (?,?,?,?)',
        [id, i, items[i].type, String(items[i].text).trim()], client);
    }
    return id;
  });

  await auditLog(req.user, existing ? 'report.update' : 'report.create', 'report', reportId, before,
    { date, login_time, logout_time, wfh_start, wfh_end, work_mode: wfhMode ? 'WFH' : 'Office', extra_reason, items, status, ...totals });
  res.status(existing ? 200 : 201).json({
    report: await withItems(await one('SELECT * FROM reports WHERE id = ?', [reportId])),
    totals,
    status,
  });
}));

// ---------- Own reports / summaries ----------
router.get('/my', auth, requireRole('employee'), aw(async (req, res) => {
  const { start, end, q: search } = req.query;
  if (!DATE_RE.test(start || '') || !DATE_RE.test(end || '')) {
    return res.status(400).json({ error: 'start and end (YYYY-MM-DD) are required' });
  }
  let reports = [];
  for (const r of await q('SELECT * FROM reports WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date DESC', [req.user.id, start, end])) {
    reports.push(await withItems(r));
  }
  if (search) {
    const needle = String(search).toLowerCase();
    reports = reports.filter((r) => r.items.some((i) => i.text.toLowerCase().includes(needle)));
  }
  res.json({ reports });
}));

router.get('/my/summary', auth, requireRole('employee'), aw(async (req, res) => {
  const type = ['day', 'week', 'month'].includes(req.query.type) ? req.query.type : 'week';
  const ref = DATE_RE.test(req.query.ref || '') ? req.query.ref : dates.todayYmd();
  const [start, end] = periodRange(type, ref);
  const data = await buildPeriodData({ userIds: [req.user.id], start, end });
  const emp = data.employees[0];
  const todayReport = await one('SELECT * FROM reports WHERE user_id = ? AND date = ?', [req.user.id, dates.todayYmd()]);
  res.json({
    period: { type, start, end },
    summary: emp ? emp.totals : {},
    days: emp ? emp.days : [],
    warnings: emp ? emp.warnings : [],
    today: { report: todayReport ? await withItems(todayReport) : null },
  });
}));

router.get('/my/warnings', auth, requireRole('employee'), aw(async (req, res) => {
  const rows = await q('SELECT date, level, created_at FROM warnings WHERE user_id = ? ORDER BY date DESC', [req.user.id]);
  res.json({ warnings: rows });
}));

// ---------- Own downloads ----------
router.get('/my/file', auth, requireRole('employee'), aw(async (req, res) => {
  const format = EXT[req.query.format] ? req.query.format : 'pdf';
  let { start, end } = req.query;
  if (!DATE_RE.test(start || '') || !DATE_RE.test(end || '')) {
    const type = ['day', 'week', 'month'].includes(req.query.type) ? req.query.type : 'week';
    const ref = DATE_RE.test(req.query.ref || '') ? req.query.ref : dates.todayYmd();
    [start, end] = periodRange(type, ref);
  }
  const data = await buildPeriodData({ userIds: [req.user.id], start, end });
  const emp = data.employees[0];
  await sendDocument(res, data, format, `${slug(emp ? emp.name : 'employee')}_${start}_to_${end}`);
}));

module.exports = router;
router.sendDocument = sendDocument;
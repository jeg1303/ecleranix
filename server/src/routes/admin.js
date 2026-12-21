const express = require('express');
const bcrypt = require('bcryptjs');
const { q, one, run, auditLog, withTransaction } = require('../db');
const { auth, requireRole } = require('../middleware/auth');
const { buildPeriodData, periodRange, buildWorkItemRows } = require('../services/reportData');
const { runEngine } = require('../services/engine');
const { getSettings, saveSettings, weeklyOffsSet } = require('../services/settingsService');
const { isWorkingDay } = require('../services/rules');
const dates = require('../utils/dates');

const router = express.Router();
router.use(auth, requireRole('admin'));
// Express 4 does not catch async handler errors automatically.
const aw = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------- Employees ----------
router.get('/employees', aw(async (req, res) => {
  const rows = await q(
    `SELECT u.id, u.name, u.email, u.active, u.created_at,
            (SELECT COUNT(*) FROM warnings WHERE user_id = u.id) AS warning_count
     FROM users u WHERE u.role = 'employee' ORDER BY u.name`
  );
  res.json({ employees: rows });
}));

router.post('/employees', aw(async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email) return res.status(400).json({ error: 'name and email are required' });
  if (await one('SELECT id FROM users WHERE lower(email) = lower(?)', [String(email).trim()])) {
    return res.status(409).json({ error: 'Email already in use' });
  }
  const hash = await bcrypt.hash(password || 'Welcome@123', 10);
  const info = await run('INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)', [name, String(email).trim(), hash, 'employee']);
  await auditLog(req.user, 'employee.create', 'user', info.lastInsertRowid, null, { name, email });
  res.status(201).json({ id: info.lastInsertRowid });
}));

router.put('/employees/:id', aw(async (req, res) => {
  const user = await one("SELECT * FROM users WHERE id = ? AND role = 'employee'", [req.params.id]);
  if (!user) return res.status(404).json({ error: 'Employee not found' });
  const { name = user.name, email = user.email, active = user.active } = req.body || {};
  if (email !== user.email && (await one('SELECT id FROM users WHERE lower(email) = lower(?)', [String(email).trim()]))) {
    return res.status(409).json({ error: 'Email already in use' });
  }
  await run('UPDATE users SET name=?, email=?, active=? WHERE id=?', [name, String(email).trim(), active ? 1 : 0, user.id]);
  await auditLog(req.user, active ? 'employee.update' : 'employee.deactivate', 'user', user.id,
    { name: user.name, email: user.email, active: user.active }, { name, email, active });
  res.json({ ok: true });
}));

router.post('/employees/:id/reset-password', aw(async (req, res) => {
  const user = await one("SELECT * FROM users WHERE id = ? AND role = 'employee'", [req.params.id]);
  if (!user) return res.status(404).json({ error: 'Employee not found' });
  const newPassword = (req.body || {}).newPassword;
  if (!newPassword || newPassword.length < 6) return res.status(400).json({ error: 'newPassword must be at least 6 characters' });
  await run('UPDATE users SET password_hash=? WHERE id=?', [await bcrypt.hash(newPassword, 10), user.id]);
  await auditLog(req.user, 'employee.reset_password', 'user', user.id, null, { email: user.email });
  res.json({ ok: true });
}));

router.delete('/employees/:id', aw(async (req, res) => {
  const user = await one("SELECT * FROM users WHERE id = ? AND role = 'employee'", [req.params.id]);
  if (!user) return res.status(404).json({ error: 'Employee not found' });

  await withTransaction(async (client) => {
    // Delete dependent rows in FK order (child → parent).
    // work_items CASCADE from reports, so deleting reports is enough there.
    await run('DELETE FROM password_resets WHERE user_id = ?', [user.id], client);
    await run('DELETE FROM reminders      WHERE user_id = ?', [user.id], client);
    await run('DELETE FROM warnings       WHERE user_id = ?', [user.id], client);
    // report_edits and report_comments CASCADE from reports, so delete reports last.
    const reportIds = await q('SELECT id FROM reports WHERE user_id = ?', [user.id], client);
    if (reportIds.length) {
      const ids = reportIds.map((r) => r.id);
      // Placeholders for the IN clause differ by engine; build them manually.
      const placeholders = ids.map(() => '?').join(',');
      await run(`DELETE FROM report_comments WHERE report_id IN (${placeholders})`, ids, client);
      await run(`DELETE FROM report_edits    WHERE report_id IN (${placeholders})`, ids, client);
      await run(`DELETE FROM work_items      WHERE report_id IN (${placeholders})`, ids, client);
      await run(`DELETE FROM reports         WHERE user_id = ?`, [user.id], client);
    }
    await run('DELETE FROM users WHERE id = ?', [user.id], client);
    await auditLog(req.user, 'employee.delete', 'user', user.id, { name: user.name, email: user.email }, null);
  });

  res.json({ ok: true, message: 'Employee deleted successfully' });
}));

// ---------- Settings & holidays ----------
router.get('/settings', aw(async (req, res) => {
  res.json({ settings: await getSettings() });
}));

router.put('/settings', aw(async (req, res) => {
  const before = await getSettings();
  const after = await saveSettings(req.body || {});
  await auditLog(req.user, 'settings.update', 'settings', null, before, after);
  res.json({ settings: after });
}));

router.get('/holidays', aw(async (req, res) => {
  res.json({ holidays: await q('SELECT date, name FROM holidays ORDER BY date') });
}));

router.post('/holidays', aw(async (req, res) => {
  const { date, name } = req.body || {};
  if (!DATE_RE.test(date || '') || !name) return res.status(400).json({ error: 'date (YYYY-MM-DD) and name are required' });
  await run('INSERT INTO holidays (date, name) VALUES (?,?) ON CONFLICT (date) DO UPDATE SET name = excluded.name', [date, name]);
  await auditLog(req.user, 'holiday.upsert', 'holiday', null, null, { date, name });
  res.json({ ok: true });
}));

router.delete('/holidays/:date', aw(async (req, res) => {
  await run('DELETE FROM holidays WHERE date = ?', [req.params.date]);
  await auditLog(req.user, 'holiday.delete', 'holiday', null, { date: req.params.date }, null);
  res.json({ ok: true });
}));

// ---------- Reports browsing (filters + keyword search) ----------
router.get('/reports', aw(async (req, res) => {
  let { start, end } = req.query;
  if (!DATE_RE.test(start || '') || !DATE_RE.test(end || '')) {
    const ref = DATE_RE.test(req.query.ref || '') ? req.query.ref : dates.todayYmd();
    [start, end] = periodRange('month', ref);
  }
  const data = await buildPeriodData({ userIds: req.query.user_id ? [Number(req.query.user_id)] : null, start, end });
  const status = req.query.status;
  const search = req.query.q ? String(req.query.q).toLowerCase() : null;
  const days = [];
  for (const emp of data.employees) {
    for (const day of emp.days) {
      if (status && day.status !== status) continue;
      if (search && !(day.items || []).some((i) => i.text.toLowerCase().includes(search))) continue;
      days.push({
        reportId: day.reportId || null,
        employeeId: emp.id, employeeName: emp.name, employeeEmail: emp.email,
        date: day.date, dateDisplay: day.dateDisplay, status: day.status,
        login: day.login || null, logout: day.logout || null, wfh: day.wfh || null,
        wfhHours: day.wfhHours || null, totalHours: day.totalHours || null, extraHours: day.extraHours || null,
        extraReason: day.extraReason || '', earlyLogout: day.earlyLogout || false, workMode: day.workMode || null,
        items: day.items || [],
      });
    }
  }
  days.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.employeeName.localeCompare(b.employeeName)));
  res.json({ period: { start, end }, team: data.team, days });
}));

// ---------- Dashboard ----------
router.get('/dashboard', aw(async (req, res) => {
  const today = dates.todayYmd();
  const settings = await getSettings();
  const holidays = new Set((await q('SELECT date FROM holidays')).map((r) => r.date));
  const offs = weeklyOffsSet(settings.weekly_offs);
  const employees = await q("SELECT * FROM users WHERE role = 'employee' AND active = 1 ORDER BY name");
  const todays = await q('SELECT user_id, status, total_hours, extra_hours, work_mode FROM reports WHERE date = ?', [today]);
  const byStatus = (s) => todays.filter((r) => r.status === s).length;
  const submitted = new Set(todays.map((r) => r.user_id));

  const start30 = dates.addDays(today, -29);
  const extraRaw = await q(
    'SELECT u.id, u.name, SUM(r.extra_hours) AS extra FROM reports r JOIN users u ON u.id = r.user_id WHERE r.date BETWEEN ? AND ? GROUP BY r.user_id, u.id, u.name ORDER BY extra DESC LIMIT 5',
    [start30, today]
  );
  const extraLeaderboard = extraRaw.map((r) => ({ ...r, extra: Math.round((Number(r.extra) || 0) * 100) / 100 }));
  const statusCounts = await q('SELECT status, COUNT(*) AS c FROM reports WHERE date BETWEEN ? AND ? GROUP BY status', [start30, today]);

  const trend = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const mStart = dates.ymd(new Date(d.getFullYear(), d.getMonth(), 1));
    const mEndRaw = dates.monthEnd(mStart);
    const mEnd = mEndRaw > today ? today : mEndRaw;
    const workingDays = dates.eachDay(mStart, mEnd).filter((x) => isWorkingDay(x, holidays, offs)).length;
    const reported = Number((await one('SELECT COUNT(*) AS c FROM reports WHERE date BETWEEN ? AND ?', [mStart, mEnd])).c);
    const hoursRaw = (await one('SELECT SUM(total_hours) AS h FROM reports WHERE date BETWEEN ? AND ?', [mStart, mEnd])).h;
    const hours = Math.round((Number(hoursRaw) || 0) * 100) / 100;
    trend.push({
      month: dates.monthLabel(mStart),
      hours,
      attendancePct: workingDays && employees.length ? Math.round((reported / (workingDays * employees.length)) * 100) : 0,
    });
  }

  const warningCounts = await q('SELECT u.id, u.name, COUNT(*) AS count FROM warnings w JOIN users u ON u.id = w.user_id GROUP BY w.user_id, u.id, u.name ORDER BY count DESC');
  const remindersToday = Number((await one('SELECT COUNT(*) AS c FROM reminders WHERE date = ?', [today])).c);

  res.json({
    today,
    isWorkingDay: isWorkingDay(today, holidays, offs),
    settings,
    totalEmployees: employees.length,
    todayStatus: { Present: byStatus('Present'), Late: byStatus('Late'), 'Extra Hours': byStatus('Extra Hours'), WFH: byStatus('WFH') },
    notSubmitted: employees.filter((e) => !submitted.has(e.id)).map((e) => ({ id: e.id, name: e.name, email: e.email })),
    extraLeaderboard,
    statusCounts,
    trend,
    warningCounts,
    remindersToday,
  });
}));

// ---------- Audit ----------
router.get('/audit', aw(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 200, 500);
  res.json({ auditLogs: await q('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?', [limit]) });
}));

// ---------- Downloads ----------
router.get('/download', aw(async (req, res) => {
  const format = ['pdf', 'docx', 'pptx', 'xlsx', 'csv'].includes(req.query.format) ? req.query.format : 'pdf';
  let { start, end } = req.query;
  if (!DATE_RE.test(start || '') || !DATE_RE.test(end || '')) {
    const type = ['day', 'week', 'month'].includes(req.query.type) ? req.query.type : 'month';
    const ref = DATE_RE.test(req.query.ref || '') ? req.query.ref : dates.todayYmd();
    [start, end] = periodRange(type, ref);
  }
  const userIds = req.query.user_id ? [Number(req.query.user_id)] : null;
  const data = await buildPeriodData({ userIds, start, end });
  const scope = userIds && data.employees.length === 1 ? data.employees[0].name : 'Team';
  await require('../routes/reports').sendDocument(res, data, format, `${String(scope).trim().replace(/\s+/g, '-')}_${start}_to_${end}`);
}));

// ---------- Work-item rows ----------
router.get('/work-items', aw(async (req, res) => {
  let { start, end } = req.query;
  if (!DATE_RE.test(start || '') || !DATE_RE.test(end || '')) [start, end] = periodRange('month', dates.todayYmd());
  const data = await buildPeriodData({ userIds: req.query.user_id ? [Number(req.query.user_id)] : null, start, end });
  res.json({ rows: buildWorkItemRows(data) });
}));

// ---------- Engine ----------
router.post('/run-engine', aw(async (req, res) => {
  const result = await runEngine();
  await auditLog(req.user, 'engine.run', 'system', null, null, result);
  res.json({ ok: true, result });
}));

module.exports = router;

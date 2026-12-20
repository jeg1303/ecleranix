const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { q, one, run, auditLog } = require('../db');
const config = require('../config');
const { auth } = require('../middleware/auth');

const router = express.Router();
const aw = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

router.get('/setup-required', aw(async (req, res) => {
  const admin = await one("SELECT id FROM users WHERE role = 'admin'");
  res.json({ setupRequired: !admin });
}));

router.post('/setup', aw(async (req, res) => {
  const admin = await one("SELECT id FROM users WHERE role = 'admin'");
  if (admin) return res.status(409).json({ error: 'Setup already completed. Please sign in.' });
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'name, email and password are required' });
  if (String(password).length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  const hash = await bcrypt.hash(password, 10);
  const info = await run('INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)',
    [String(name).trim(), String(email).trim().toLowerCase(), hash, 'admin']);
  await auditLog({ id: info.lastInsertRowid, email }, 'setup.admin_created', 'user', info.lastInsertRowid, null, { name, email });
  res.status(201).json({ ok: true });
}));

router.post('/login', aw(async (req, res) => {
  const { email, password, portal } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
  const user = await one('SELECT * FROM users WHERE lower(email) = lower(?)', [String(email).trim()]);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  if (!user.active) return res.status(403).json({ error: 'Account deactivated. Contact admin.' });
  if (portal && user.role !== portal) {
    return res.status(401).json({ error: user.role === 'admin' ? 'Use the Admin login page.' : 'Use the Employee login page.' });
  }
  const token = jwt.sign({ id: user.id, role: user.role, name: user.name, email: user.email },
    config.jwtSecret, { expiresIn: config.jwtExpiresIn });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}));

router.get('/me', auth, aw(async (req, res) => {
  const user = await one('SELECT id, name, email, role, active FROM users WHERE id = ?', [req.user.id]);
  if (!user || !user.active) return res.status(401).json({ error: 'Account not found or deactivated' });
  res.json({ user });
}));

router.put('/password', auth, aw(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'currentPassword and newPassword are required' });
  if (String(newPassword).length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters' });
  const user = await one('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  await run('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(newPassword, 10), user.id]);
  await auditLog({ id: user.id, email: user.email }, 'profile.password_change', 'user', user.id, null, { email: user.email });
  res.json({ ok: true });
}));

router.post('/forgot-password', aw(async (req, res) => {
  const email = String((req.body || {}).email || '').trim().toLowerCase();
  const user = await one("SELECT * FROM users WHERE role = 'admin' AND active = 1 AND lower(email) = lower(?)", [email]);
  if (user) {
    const code = crypto.randomBytes(5).toString('hex').toUpperCase();
    const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    await run('DELETE FROM password_resets WHERE user_id = ?', [user.id]);
    await run('INSERT INTO password_resets (user_id, code_hash, expires_at) VALUES (?,?,?)',
      [user.id, sha256(code), expires]);
    await auditLog({ id: user.id, email: user.email }, 'admin.forgot_password_requested', 'user', user.id, null, { email: user.email });
    console.log(`[admin-recovery] Recovery code for ${user.email}: ${code} (valid 30 minutes)`);
  }
  res.json({ ok: true, message: 'If that admin account exists, a recovery code was generated and printed to the server console. It is valid for 30 minutes.' });
}));

router.post('/reset-password', aw(async (req, res) => {
  const { email, code, newPassword } = req.body || {};
  if (!email || !code || !newPassword) return res.status(400).json({ error: 'email, code and newPassword are required' });
  if (String(newPassword).length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters' });
  const user = await one("SELECT * FROM users WHERE role = 'admin' AND lower(email) = lower(?)", [String(email).trim()]);
  if (!user) return res.status(401).json({ error: 'Invalid recovery code' });
  const reset = await one('SELECT * FROM password_resets WHERE user_id = ? ORDER BY id DESC LIMIT 1', [user.id]);
  if (!reset || reset.code_hash !== sha256(String(code).toUpperCase()) || reset.expires_at < new Date().toISOString()) {
    return res.status(401).json({ error: 'Invalid or expired recovery code' });
  }
  await run('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(newPassword, 10), user.id]);
  await run('DELETE FROM password_resets WHERE user_id = ?', [user.id]);
  await auditLog({ id: user.id, email: user.email }, 'admin.password_recovered', 'user', user.id, null, { email: user.email });
  res.json({ ok: true, message: 'Password updated. Sign in with the new password.' });
}));

module.exports = router;

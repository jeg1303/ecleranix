import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Card, Stat, Field, inputCls, btnCls, btnAltCls, Badge } from '../components/ui.jsx';

const CONTROLS = [
  ['/admin', 'Dashboard', 'Attendance, statuses, leaderboards and charts'],
  ['/admin/reports', 'All Reports', 'Filter and search every employee report'],
  ['/admin/employees', 'Employees', 'Add, edit, deactivate and reset passwords'],
  ['/admin/settings', 'Timings & Holidays', 'Office timings, weekly offs, holidays, engine'],
  ['/admin/audit', 'Audit Log', 'Every report edit and admin action'],
];

export default function AdminProfile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dash, setDash] = useState(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  useEffect(() => {
    api.get('/admin/dashboard').then((r) => setDash(r.data)).catch(() => {});
  }, []);

  const savePassword = async (e) => {
    e.preventDefault();
    setPwErr(''); setPwMsg('');
    if (pw.newPassword !== pw.confirmPassword) {
      setPwErr('New password and confirmation do not match.');
      return;
    }
    try {
      await api.put('/auth/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setPwMsg('Password changed. Use the new password at the next login.');
      setPw({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setPwErr(errMsg(err));
    }
  };

  return (
    <Layout role="admin" title="Admin Profile">
      <div className="space-y-4">
        <Card title="Account">
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div><span className="font-semibold">Name:</span> {user?.name}</div>
            <div><span className="font-semibold">Email:</span> {user?.email}</div>
            <div><span className="font-semibold">Role:</span> <Badge color="violet">Administrator</Badge></div>
            <div><span className="font-semibold">Today:</span> {dash?.isWorkingDay ? 'Working day' : 'Non-working day'} · {dash?.remindersToday ?? 0} reminders sent</div>
          </div>
        </Card>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Stat label="Active employees" value={dash?.totalEmployees ?? '-'} />
          <Stat label="Present today" value={dash?.todayStatus?.Present ?? '-'} tone="green" />
          <Stat label="Late today" value={dash?.todayStatus?.Late ?? '-'} tone="amber" />
          <Stat label="Total warnings" value={dash?.warningCounts?.reduce((s, w) => s + w.count, 0) ?? '-'} tone="amber" />
        </div>

        <Card title="All admin controls">
          <ul className="grid sm:grid-cols-2 gap-3">
            {CONTROLS.map(([to, label, desc]) => (
              <li key={to}>
                <Link to={to} className="block rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-400 p-3">
                  <div className="font-semibold">{label}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{desc}</div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Change password">
          <form onSubmit={savePassword} className="space-y-3 max-w-md">
            <Field label="Current password">
              <input type="password" className={inputCls} value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
            </Field>
            <Field label="New password (min 6 characters)">
              <input type="password" className={inputCls} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required minLength={6} />
            </Field>
            <Field label="Confirm new password">
              <input type="password" className={inputCls} value={pw.confirmPassword} onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })} required />
            </Field>
            {pwErr && <div className="text-sm text-red-600">{pwErr}</div>}
            {pwMsg && <div className="text-sm text-emerald-600">{pwMsg}</div>}
            <button className={btnCls}>Change password</button>
          </form>
        </Card>

        <Card title="Session">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm text-slate-600 dark:text-slate-300">Signed in as {user?.email}.</div>
            <button
              onClick={() => { logout(); navigate('/'); }}
              className="rounded-lg bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-bold text-base px-6 py-3"
            >
              Log out
            </button>
          </div>
        </Card>
      </div>
    </Layout>
  );
}

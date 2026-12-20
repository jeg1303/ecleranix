import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Card, Stat, Field, inputCls, btnCls, statusBadge, Badge } from '../components/ui.jsx';

export default function Profile() {
  const { user, logout } = useAuth();
  const [summary, setSummary] = useState(null);
  const [today, setToday] = useState(null);
  const [recentComments, setRecentComments] = useState([]);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  useEffect(() => {
    api.get('/reports/my/summary?type=month').then((r) => {
      setSummary(r.data.summary);
      setToday(r.data.today.report);
      // Load comments on today's report if it exists
      if (r.data.today.report) {
        api.get(`/features/comments/${r.data.today.report.id}`).then((c) => setRecentComments(c.data.comments)).catch(() => {});
      }
    }).catch(() => {});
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

  const s = summary || {};

  return (
    <Layout role="employee" title="Profile">
      <div className="space-y-4">
        <Card title="My details">
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div><span className="font-semibold">Name:</span> {user?.name} <span className="text-slate-400">(changed by admin only)</span></div>
            <div><span className="font-semibold">Email:</span> {user?.email}</div>
            <div><span className="font-semibold">Today's login:</span> {today ? today.login_time : 'Not submitted yet'}</div>
            <div><span className="font-semibold">Today's logout:</span> {today ? today.logout_time : '-'}</div>
            <div>
              <span className="font-semibold">Today's status:</span>{' '}
              {today ? (statusBadge[today.status] || today.status) : <span className="text-slate-400">pending submission</span>}
            </div>
            {today && today.wfh_start && (
              <div><span className="font-semibold">Today's WFH:</span> {today.wfh_start} to {today.wfh_end}</div>
            )}
          </div>
        </Card>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Stat label="Days present (month)" value={s.present ?? '-'} tone="green" />
          <Stat label="Late days" value={s.late ?? '-'} tone="amber" />
          <Stat label="Absent days" value={s.absent ?? '-'} tone="red" />
          <Stat label="WFH days" value={s.wfh ?? '-'} tone="blue" />
          <Stat label="Extra hours" value={s.extraHours ?? '-'} tone="violet" />
          <Stat label="Total hours" value={s.totalHours ?? '-'} tone="blue" />
          <Stat label="Working days" value={s.workingDays ?? '-'} />
          <Stat label="Warnings" value={s.warnings ?? '-'} tone={s.warnings ? 'red' : 'slate'} />
        </div>

        {recentComments.length > 0 && (
          <Card title="Admin feedback on today's report" className="border-blue-200 dark:border-blue-700">
            {recentComments.map((c) => (
              <div key={c.id} className="pb-2 mb-2 border-b border-slate-100 dark:border-slate-700 last:border-0 last:mb-0 text-sm">
                <div className="flex items-center gap-2">
                  <Badge color={c.status === 'approved' ? 'green' : c.status === 'needs_revision' ? 'red' : 'blue'}>
                    {c.status.replace('_', ' ')}
                  </Badge>
                  <span className="text-slate-500 text-xs">{c.admin_name} · {String(c.updated_at).slice(0, 16)}</span>
                </div>
                {c.comment && <p className="mt-1 text-slate-700 dark:text-slate-300">{c.comment}</p>}
              </div>
            ))}
          </Card>
        )}

        <Card title="Change password">          <form onSubmit={savePassword} className="space-y-3 max-w-md">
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
              onClick={logout}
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

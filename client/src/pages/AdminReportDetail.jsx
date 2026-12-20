/**
 * Admin view of a single report: edit history, comments, missed-logout fix.
 * Reached via a "Review" button on AllReports.
 */
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { Card, Field, inputCls, btnCls, btnAltCls, Badge, Empty, ReportCard, statusBadge, timeDisplay, dateDisplay } from '../components/ui.jsx';

export default function AdminReportDetail() {
  const { reportId } = useParams();
  const navigate = useNavigate();
  const [report, setReport] = useState(null);
  const [edits, setEdits] = useState([]);
  const [comments, setComments] = useState([]);
  const [commentForm, setCommentForm] = useState({ status: 'reviewed', comment: '' });
  const [logoutFix, setLogoutFix] = useState({ logout_time: '', reason: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadReport = async () => {
    try {
      const r = await api.get('/admin/reports', { params: { start: '2000-01-01', end: '2099-12-31' } });
      const day = r.data.days.find((d) => String(d.reportId) === String(reportId) ||
        (d.items && d.reportId === undefined));
      // Fetch the specific report via reports list lookup
    } catch { }
  };

  const load = () => {
    api.get(`/features/edits/${reportId}`).then((r) => setEdits(r.data.edits)).catch(() => {});
    api.get(`/features/comments/${reportId}`).then((r) => setComments(r.data.comments)).catch(() => {});
  };

  useEffect(() => { load(); }, [reportId]);

  const saveComment = async (e) => {
    e.preventDefault(); setMsg(''); setErr('');
    try {
      await api.post(`/features/comments/${reportId}`, commentForm);
      setMsg('Comment saved. Employee will see it on their Profile.');
      load();
    } catch (ex) { setErr(errMsg(ex)); }
  };

  const fixLogout = async (e) => {
    e.preventDefault(); setMsg(''); setErr('');
    try {
      await api.post(`/features/admin/logout-fix/${reportId}`, logoutFix);
      setMsg('Logout time updated and recorded in edit history.');
      load();
    } catch (ex) { setErr(errMsg(ex)); }
  };

  return (
    <Layout role="admin" title="Report Detail">
      <div className="max-w-2xl mx-auto space-y-4">
        <button className={btnAltCls} onClick={() => navigate(-1)}>← Back</button>

        {/* Comment / review */}
        <Card title="Admin review">
          <form onSubmit={saveComment} className="space-y-3">
            <Field label="Status">
              <select className={inputCls} value={commentForm.status} onChange={(e) => setCommentForm({ ...commentForm, status: e.target.value })}>
                <option value="reviewed">Reviewed</option>
                <option value="approved">Approved</option>
                <option value="needs_revision">Needs revision</option>
              </select>
            </Field>
            <Field label="Feedback for employee (optional)">
              <textarea className={`${inputCls} resize-none`} rows={3} value={commentForm.comment}
                onChange={(e) => setCommentForm({ ...commentForm, comment: e.target.value })}
                placeholder="e.g. Good work! Please add more detail on the deployment steps." />
            </Field>
            <button className={btnCls}>Save review</button>
          </form>
        </Card>

        {/* Existing comments */}
        {comments.length > 0 && (
          <Card title="Existing comments">
            {comments.map((c) => (
              <div key={c.id} className="border-b border-slate-100 dark:border-slate-700 py-2 text-sm">
                <div className="flex gap-2 items-center">
                  <Badge color={c.status === 'approved' ? 'green' : c.status === 'needs_revision' ? 'red' : 'blue'}>
                    {c.status.replace('_', ' ')}
                  </Badge>
                  <span className="text-slate-500">{c.admin_name} · {c.updated_at}</span>
                </div>
                {c.comment && <p className="mt-1 text-slate-700 dark:text-slate-300">{c.comment}</p>}
              </div>
            ))}
          </Card>
        )}

        {/* Missed logout fix */}
        <Card title="Fix missing logout time">
          <form onSubmit={fixLogout} className="space-y-3">
            <Field label="Correct logout time (HH:MM)">
              <input type="time" className={inputCls} value={logoutFix.logout_time}
                onChange={(e) => setLogoutFix({ ...logoutFix, logout_time: e.target.value })} required />
            </Field>
            <Field label="Reason">
              <input className={inputCls} value={logoutFix.reason}
                onChange={(e) => setLogoutFix({ ...logoutFix, reason: e.target.value })}
                placeholder="e.g. Employee forgot to log out before leaving" required />
            </Field>
            <button className={btnAltCls}>Apply fix</button>
          </form>
        </Card>

        {/* Edit history */}
        <Card title="Edit history">
          {edits.length === 0 ? (
            <Empty text="No edits recorded." />
          ) : (
            <ul className="text-sm space-y-1">
              {edits.map((e) => (
                <li key={e.id} className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-700 py-1.5">
                  <span className="text-slate-500 font-mono">{e.changed_at}</span>
                  <span className="font-semibold">{e.editor_name}</span>
                  <Badge color="slate">{e.editor_role}</Badge>
                  {!!e.late_edit && <Badge color="amber">Late edit</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {msg && <div className="text-sm text-emerald-700 bg-emerald-50 dark:bg-emerald-900/40 rounded-lg px-4 py-2">{msg}</div>}
        {err && <div className="text-sm text-red-600 bg-red-50 dark:bg-red-900/40 rounded-lg px-4 py-2">{err}</div>}
      </div>
    </Layout>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import Layout from '../components/Layout.jsx';
import api, { errMsg, downloadFile } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { Card, Stat, statusBadge, levelBadge, Badge, Empty, btnCls, btnAltCls, ReportCard, timeDisplay, dateDisplay } from '../components/ui.jsx';
import CalendarView from '../components/CalendarView.jsx';

const todayStr = () => new Date().toISOString().slice(0, 10);
const monthStartStr = () => `${todayStr().slice(0, 7)}-01`;

export default function MyReports() {
  const { user } = useAuth();
  const [mode, setMode] = useState('month');
  const [ref, setRef] = useState(todayStr());
  const [custom, setCustom] = useState({ start: monthStartStr(), end: todayStr() });
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [reports, setReports] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const range = useMemo(() => {
    if (mode === 'day') return [ref, ref];
    if (mode === 'custom') return [custom.start, custom.end];
    if (mode === 'month' || mode === 'calendar') {
      const [y, m] = ref.split('-').map(Number);
      const last = new Date(y, m, 0).getDate();
      return [`${ref.slice(0, 7)}-01`, `${ref.slice(0, 7)}-${String(last).padStart(2, '0')}`];
    }
    const d = new Date(ref + 'T00:00:00');
    const dow = (d.getDay() + 6) % 7;
    const start = new Date(d); start.setDate(d.getDate() - dow);
    const end = new Date(start); end.setDate(start.getDate() + 6);
    const fmt = (x) => x.toISOString().slice(0, 10);
    return [fmt(start), fmt(end)];
  }, [mode, ref, custom]);

  useEffect(() => {
    setError('');
    const summaryParams = mode === 'custom' ? { start: range[0], end: range[1] } : { type: mode, ref };
    Promise.all([
      api.get('/reports/my/summary', { params: summaryParams }),
      api.get('/reports/my', { params: { start: range[0], end: range[1], q: q || undefined } }),
    ])
      .then(([s, l]) => {
        setData(s.data);
        setReports(l.data.reports);
      })
      .catch((e) => setError(errMsg(e)));
  }, [mode, ref, custom, q, range]);

  const download = async (format) => {
    setBusy(format);
    try {
      await downloadFile(`/reports/my/file?format=${format}&start=${range[0]}&end=${range[1]}`, `my_report.${format}`);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const s = data?.summary || {};

  return (
    <Layout role="employee" title="My Reports">
      <div className="flex flex-wrap items-end gap-3 mb-6">
        <div>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">View</span>
          <div className="flex rounded-lg border border-slate-300 dark:border-slate-600 overflow-hidden">
            {['day', 'week', 'month', 'custom', 'calendar'].map((m) => (
              <button key={m} onClick={() => setMode(m)} className={`px-3 py-2 text-sm font-semibold ${mode === m ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'}`}>
                {m === 'calendar' ? '📅 Cal' : m[0].toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
        </div>
        {mode !== 'custom' && (
          <label className="block">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">Reference date</span>
            <input type="date" className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900" value={ref} max={todayStr()} onChange={(e) => setRef(e.target.value)} />
          </label>
        )}
        {mode === 'custom' && (
          <>
            <label className="block">
              <span className="text-xs font-semibold text-slate-500 uppercase block mb-1">From</span>
              <input type="date" className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900" value={custom.start} onChange={(e) => setCustom({ ...custom, start: e.target.value })} />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-500 uppercase block mb-1">To</span>
              <input type="date" className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900" value={custom.end} onChange={(e) => setCustom({ ...custom, end: e.target.value })} />
            </label>
          </>
        )}
        <label className="block flex-1 min-w-[220px]">
          <span className="text-xs font-semibold text-slate-500 uppercase block mb-1">Search work text</span>
          <input className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm w-full bg-white dark:bg-slate-900" placeholder="e.g. hackathon, staging, defect" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {error && <div className="text-red-600 text-sm mb-4">{error}</div>}

      <div className="flex flex-wrap gap-2 mb-6">
        {mode !== 'calendar' && ['pdf', 'docx', 'pptx', 'xlsx', 'csv'].map((f) => (
          <button key={f} className={f === 'pdf' ? btnCls : btnAltCls} disabled={!!busy} onClick={() => download(f)}>
            {busy === f ? 'Preparing...' : `Download ${f.toUpperCase()}`}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <Stat label="Working days" value={s.workingDays ?? '-'} />
        <Stat label="Total hours" value={s.totalHours ?? '-'} tone="blue" />
        <Stat label="Extra hours" value={s.extraHours ?? '-'} tone="violet" />
        <Stat label="WFH days" value={s.wfh ?? '-'} tone="blue" />
        <Stat label="Present" value={s.present ?? '-'} tone="green" />
        <Stat label="Late" value={s.late ?? '-'} tone="amber" />
        <Stat label="Absent" value={s.absent ?? '-'} tone="red" />
        <Stat label="Warnings" value={s.warnings ?? '-'} tone={s.warnings ? 'red' : 'slate'} />
      </div>

      <Card title={`Reports (${reports.length}) - report layout`}>
        {reports.length === 0 ? (
          <Empty text="No reports yet for this view or search." />
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {reports.map((r) => (
              <ReportCard
                key={r.id}
                name={user?.name || ''}
                dateDisplay={dateDisplay(r.date)}
                login={timeDisplay(r.login_time)}
                logout={timeDisplay(r.logout_time)}
                wfh={r.wfh_start && r.wfh_end ? `${timeDisplay(r.wfh_start)} to ${timeDisplay(r.wfh_end)}` : ''}
                status={statusBadge[r.status] || <Badge>{r.status}</Badge>}
                items={r.items}
                extra={<div className="text-xs text-slate-500 mt-1">Total {r.total_hours}h · Extra {r.extra_hours}h{r.extra_reason ? ` · ${r.extra_reason}` : ''}{r.early_logout ? ' · Early logout' : ''}</div>}
              />
            ))}
          </div>
        )}
      </Card>

      {(data?.warnings || []).length > 0 && (
        <Card title="Warnings" className="mt-6">
          <ul className="text-sm space-y-1">
            {data.warnings.map((w, i) => (
              <li key={i} className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-700 py-1">
                <span className="font-mono">{w.date}</span>
                {levelBadge[w.level] || w.level}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Calendar view */}
      {mode === 'calendar' && data?.days && (
        <Card title="Calendar" className="mt-6">
          <CalendarView days={data.days} refDate={ref} />
        </Card>
      )}
    </Layout>
  );
}

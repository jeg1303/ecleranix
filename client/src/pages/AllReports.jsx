import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout.jsx';
import api, { errMsg, downloadFile } from '../api.js';
import { Card, statusBadge, Badge, Empty, btnCls, btnAltCls, ReportCard } from '../components/ui.jsx';

const todayStr = () => new Date().toISOString().slice(0, 10);
const monthStartStr = () => `${todayStr().slice(0, 7)}-01`;

/** Group day entries by project heading extracted from items */
function groupByProject(days) {
  const projects = {};
  for (const d of days) {
    if (!d.items || d.items.length === 0) {
      (projects['(no project heading)'] = projects['(no project heading)'] || []).push({ day: d, items: d.items });
      continue;
    }
    let cur = '(no project heading)';
    let curItems = [];
    for (const it of d.items) {
      if (it.type === 'heading') {
        if (curItems.length) {
          (projects[cur] = projects[cur] || []).push({ day: d, items: curItems });
          curItems = [];
        }
        cur = it.text;
      } else {
        curItems.push(it);
      }
    }
    if (curItems.length) (projects[cur] = projects[cur] || []).push({ day: d, items: curItems });
  }
  return projects;
}

export default function AllReports() {
  const [employees, setEmployees] = useState([]);
  const [filters, setFilters] = useState({ user_id: '', start: monthStartStr(), end: todayStr(), status: '', q: '' });
  const [days, setDays] = useState([]);
  const [team, setTeam] = useState(null);
  const [view, setView] = useState('reports'); // 'reports' | 'projects'
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    api.get('/admin/employees').then((r) => setEmployees(r.data.employees)).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      api
        .get('/admin/reports', { params: { ...filters, status: filters.status || undefined, q: filters.q || undefined } })
        .then((r) => { setDays(r.data.days); setTeam(r.data.team); })
        .catch((e) => setError(errMsg(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [filters]);

  const download = async (format) => {
    setBusy(format);
    try {
      const params = new URLSearchParams({ format, start: filters.start, end: filters.end });
      if (filters.user_id) params.set('user_id', filters.user_id);
      await downloadFile(`/admin/download?${params.toString()}`, `report.${format}`);
    } catch (e) { setError(errMsg(e)); } finally { setBusy(''); }
  };

  const projects = groupByProject(days);

  return (
    <Layout role="admin" title="All Reports">
      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <label className="block">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">Employee</span>
          <select className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900"
            value={filters.user_id} onChange={(e) => setFilters({ ...filters, user_id: e.target.value })}>
            <option value="">Whole team</option>
            {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">From</span>
          <input type="date" className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900"
            value={filters.start} onChange={(e) => setFilters({ ...filters, start: e.target.value })} />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">To</span>
          <input type="date" className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900"
            value={filters.end} onChange={(e) => setFilters({ ...filters, end: e.target.value })} />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">Status</span>
          <select className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900"
            value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">Any</option>
            {['Present', 'Late', 'Extra Hours', 'WFH', 'Absent'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="block flex-1 min-w-[200px]">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">Search work text</span>
          <input className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm w-full bg-white dark:bg-slate-900"
            placeholder="e.g. hackathon, deploy, review" value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
        </label>
        <div className="flex flex-wrap gap-2 ml-auto">
          {['pdf', 'docx', 'pptx', 'xlsx', 'csv'].map((f) => (
            <button key={f} className={f === 'pdf' ? btnCls : btnAltCls} disabled={!!busy} onClick={() => download(f)}>
              {busy === f ? '…' : f.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="text-sm text-red-600 mb-4">{error}</div>}

      {/* Team totals */}
      {team && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4 text-xs">
          {[['Days', team.workingDays], ['Hours', team.totalHours], ['Extra hrs', team.extraHours], ['Absent', team.absent], ['Warnings', team.warnings]].map(([l, v]) => (
            <div key={l} className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-2">
              <div className="text-slate-500 dark:text-slate-400">{l}</div>
              <div className="font-bold text-base">{v}</div>
            </div>
          ))}
        </div>
      )}

      {/* View toggle */}
      <div className="flex gap-2 mb-4">
        <button onClick={() => setView('reports')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${view === 'reports' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}`}>
          Report view
        </button>
        <button onClick={() => setView('projects')} className={`rounded-lg px-4 py-2 text-sm font-semibold ${view === 'projects' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}`}>
          Project view
        </button>
      </div>

      {/* Report view */}
      {view === 'reports' && (
        <Card title={`Day entries (${days.length})`}>
          {days.length === 0 ? <Empty text="No reports for these filters." /> : (
            <div className="space-y-3">
              {days.map((d) => (
                <div key={`${d.employeeId}-${d.date}`}>
                  <ReportCard
                    name={d.employeeName}
                    dateDisplay={d.dateDisplay}
                    login={d.login || ''}
                    logout={d.logout || ''}
                    wfh={d.wfh || ''}
                    status={statusBadge[d.status] || <Badge>{d.status}</Badge>}
                    items={d.items}
                    extra={
                      <div className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                        {d.totalHours != null && <span>Total {d.totalHours}h</span>}
                        {d.extraHours > 0 && <span>· Extra {d.extraHours}h</span>}
                        {d.extraReason && <span>· {d.extraReason}</span>}
                        {d.earlyLogout && <Badge color="amber">Early logout</Badge>}
                        {d.reportId && (
                          <Link to={`/admin/report/${d.reportId}`}
                            className="ml-auto text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                            Review →
                          </Link>
                        )}
                      </div>
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Project view */}
      {view === 'projects' && (
        <div className="space-y-4">
          {days.length === 0 ? <Empty text="No reports for these filters." /> : (
            Object.entries(projects).sort(([a], [b]) => a.localeCompare(b)).map(([project, entries]) => (
              <Card key={project} title={project}>
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  {entries.length} day-entries · {entries.map((e) => e.day.employeeName).filter((v, i, a) => a.indexOf(v) === i).join(', ')}
                </div>
                <div className="space-y-2">
                  {entries.map((entry, idx) => (
                    <div key={idx} className="rounded-lg border border-slate-100 dark:border-slate-700 p-3 text-sm">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold">{entry.day.employeeName}</span>
                        <span className="text-slate-500 font-mono">{entry.day.dateDisplay}</span>
                        {statusBadge[entry.day.status] || <Badge>{entry.day.status}</Badge>}
                      </div>
                      <ol className="ml-2 space-y-0.5 text-slate-700 dark:text-slate-300">
                        {entry.items.map((it, i) => (
                          <li key={i}>{it.type === 'bullet' ? `• ${it.text}` : `${i + 1}. ${it.text}`}</li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </Layout>
  );
}

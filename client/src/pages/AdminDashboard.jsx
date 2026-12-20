import React, { useEffect, useState } from 'react';
import { BarChart, Bar, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer } from 'recharts';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { Card, Stat, Table, Badge, Empty, btnCls } from '../components/ui.jsx';

export default function AdminDashboard() {
  const [dash, setDash] = useState(null);
  const [error, setError] = useState('');
  const [engineMsg, setEngineMsg] = useState('');

  useEffect(() => {
    api.get('/admin/dashboard').then((r) => setDash(r.data)).catch((e) => setError(errMsg(e)));
  }, []);

  const runEngine = async () => {
    setEngineMsg('Running...');
    try {
      const res = await api.post('/admin/run-engine');
      setEngineMsg(`Engine finished: ${JSON.stringify(res.data.result)}`);
      api.get('/admin/dashboard').then((r) => setDash(r.data));
    } catch (e) {
      setEngineMsg(errMsg(e));
    }
  };

  const statusPie = dash
    ? [
        { name: 'Present', value: dash.todayStatus.Present },
        { name: 'Late', value: dash.todayStatus.Late },
        { name: 'Extra Hours', value: dash.todayStatus['Extra Hours'] },
        { name: 'WFH', value: dash.todayStatus.WFH },
        { name: 'Not submitted', value: dash.notSubmitted.length },
      ]
    : [];
  const pieColors = { Present: '#10b981', Late: '#f59e0b', 'Extra Hours': '#7c3aed', WFH: '#2563eb', 'Not submitted': '#dc2626' };
  const status30 = Object.fromEntries((dash?.statusCounts || []).map((r) => [r.status, r.c]));

  return (
    <Layout role="admin" title="Admin Dashboard">
      {error && <div className="text-red-600 text-sm mb-4">{error}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <Stat label="Active employees" value={dash?.totalEmployees ?? '-'} />
        <Stat label="Present today" value={dash?.todayStatus?.Present ?? '-'} tone="green" />
        <Stat label="Late today" value={dash?.todayStatus?.Late ?? '-'} tone="amber" />
        <Stat label="Absent today" value={dash?.notSubmitted?.length ?? '-'} tone={dash?.notSubmitted?.length ? 'red' : 'slate'} hint={dash?.isWorkingDay ? 'Working day' : 'Non-working day'} />
        <Stat label="WFH today" value={dash?.todayStatus?.WFH ?? '-'} tone="blue" />
        <Stat label="Extra hours today" value={dash?.todayStatus?.['Extra Hours'] ?? '-'} tone="violet" />
        <Stat label="Reminders sent today" value={dash?.remindersToday ?? '-'} />
        <Stat label="Total warnings" value={dash?.warningCounts?.reduce((s, w) => s + w.count, 0) ?? '-'} tone="amber" />
      </div>

      <div className="flex items-center gap-3 mb-6">
        <button className={btnCls} onClick={runEngine}>Run nightly engine now</button>
        <span className="text-xs text-slate-500">Marks absences and the warning ladder; also runs on cron.</span>
      </div>
      {engineMsg && <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 mb-6">{engineMsg}</div>}

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <Card title="Today's status split">
          {statusPie.every((s) => !s.value) ? (
            <Empty text="No reports yet. Today's chart fills in once employees submit." />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={statusPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                  {statusPie.map((d) => (
                    <Cell key={d.name} fill={pieColors[d.name] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card title="Extra-hours leaderboard (30 days)">
          {(dash?.extraLeaderboard || []).length === 0 ? (
            <Empty text="No extra hours logged yet." />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={dash.extraLeaderboard}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="extra" fill="#7c3aed" name="Extra hours" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card title="Status counts (30 days)">
          <Table head={['Status', 'Reports']}>
            {['Present', 'Late', 'Extra Hours', 'WFH'].map((st) => (
              <tr key={st}>
                <td className="py-2 pr-4 font-semibold">{st}</td>
                <td className="py-2 pr-4">{status30[st] || 0}</td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="6-month hours & attendance trend">
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={dash?.trend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="hours" stroke="#2563eb" name="Hours" />
              <Line type="monotone" dataKey="attendancePct" stroke="#10b981" name="Attendance %" />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="Who hasn't submitted today">
          {(dash?.notSubmitted || []).length === 0 ? (
            <Empty text={dash?.totalEmployees ? 'Everyone has submitted, or nothing is due today.' : 'No employees yet. Add employees to see attendance.'} />
          ) : (
            <ul className="text-sm space-y-1">
              {dash.notSubmitted.map((e) => (
                <li key={e.id} className="flex justify-between border-b border-slate-100 dark:border-slate-700 py-1">
                  <span className="font-semibold">{e.name}</span>
                  <span className="text-slate-500">{e.email}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Warning counts by employee">
          {(dash?.warningCounts || []).length === 0 ? (
            <Empty text="No warnings recorded." />
          ) : (
            <Table head={['Employee', 'Warnings']}>
              {dash.warningCounts.map((w) => (
                <tr key={w.id}>
                  <td className="py-2 pr-4 font-semibold">{w.name}</td>
                  <td className="py-2 pr-4"><Badge color={w.count >= 3 ? 'red' : 'amber'}>{w.count}</Badge></td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </Layout>
  );
}

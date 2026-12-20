import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { Card, Field, inputCls, btnCls, btnAltCls, Table, Empty } from '../components/ui.jsx';

const DAYS = [
  { n: 0, label: 'Sunday' }, { n: 1, label: 'Monday' }, { n: 2, label: 'Tuesday' }, { n: 3, label: 'Wednesday' },
  { n: 4, label: 'Thursday' }, { n: 5, label: 'Friday' }, { n: 6, label: 'Saturday' },
];

export default function AdminSettings() {
  const [settings, setSettings] = useState(null);
  const [offs, setOffs] = useState(new Set([0, 6]));
  const [holidays, setHolidays] = useState([]);
  const [holiday, setHoliday] = useState({ date: '', name: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [engineMsg, setEngineMsg] = useState('');

  const load = () => {
    api.get('/admin/settings').then((r) => {
      setSettings(r.data.settings);
      setOffs(new Set(r.data.settings.weekly_offs || [0, 6]));
    }).catch((e) => setError(errMsg(e)));
    api.get('/admin/holidays').then((r) => setHolidays(r.data.holidays)).catch(() => {});
  };
  useEffect(load, []);

  const saveTimings = async (e) => {
    e.preventDefault();
    setError(''); setMessage('');
    try {
      const res = await api.put('/admin/settings', { ...settings, weekly_offs: [...offs].sort() });
      setSettings(res.data.settings);
      setMessage('Timings, grace and weekly offs saved. New submissions and the rules engine use them immediately.');
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const addHoliday = async (e) => {
    e.preventDefault();
    setError(''); setMessage('');
    try {
      await api.post('/admin/holidays', holiday);
      setMessage('Holiday saved.');
      setHoliday({ date: '', name: '' });
      load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const removeHoliday = async (date) => {
    await api.delete(`/admin/holidays/${date}`).catch(() => {});
    load();
  };

  const runEngine = async () => {
    setEngineMsg('Running...');
    try {
      const res = await api.post('/admin/run-engine');
      setEngineMsg(`Engine finished: ${JSON.stringify(res.data.result)}`);
    } catch (e) {
      setEngineMsg(errMsg(e));
    }
  };

  return (
    <Layout role="admin" title="Timings & Holidays">
      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="Fixed timings & weekly offs">
          {settings && (
            <form onSubmit={saveTimings} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Field label="Office start (24h HH:MM)">
                  <input className={inputCls} value={settings.office_start} onChange={(e) => setSettings({ ...settings, office_start: e.target.value })} />
                </Field>
                <Field label="Office end (24h HH:MM)">
                  <input className={inputCls} value={settings.office_end} onChange={(e) => setSettings({ ...settings, office_end: e.target.value })} />
                </Field>
              </div>
              <Field label="Late-login grace (minutes)">
                <input type="number" className={inputCls} value={settings.grace_minutes} onChange={(e) => setSettings({ ...settings, grace_minutes: Number(e.target.value) })} />
              </Field>
              <div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide block">Weekly offs</span>
                <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {DAYS.map((d) => (
                    <label key={d.n} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="h-5 w-5"
                        checked={offs.has(d.n)}
                        onChange={(e) => {
                          const next = new Set(offs);
                          if (e.target.checked) next.add(d.n); else next.delete(d.n);
                          setOffs(next);
                        }}
                      />
                      {d.label}
                    </label>
                  ))}
                </div>
              </div>
              <button className={btnCls}>Save settings</button>
            </form>
          )}
          <p className="text-xs text-slate-400 mt-3">
            Login/logout fields on the employee report are prefilled with the office start/end. Extra hours are counted past the office end plus any WFH window.
          </p>
        </Card>

        <Card title="Holidays">
          <form onSubmit={addHoliday} className="space-y-3 mb-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <input type="date" className={inputCls} value={holiday.date} onChange={(e) => setHoliday({ ...holiday, date: e.target.value })} required />
              </Field>
              <Field label="Name">
                <input className={inputCls} value={holiday.name} onChange={(e) => setHoliday({ ...holiday, name: e.target.value })} required />
              </Field>
            </div>
            <button className={btnAltCls}>Add / update holiday</button>
          </form>
          {holidays.length === 0 ? (
            <Empty text="No holidays configured yet." />
          ) : (
            <Table head={['Date', 'Name', '']}>
              {holidays.map((h) => (
                <tr key={h.date}>
                  <td className="py-2 pr-4 font-mono">{h.date}</td>
                  <td className="py-2 pr-4">{h.name}</td>
                  <td className="py-2 pr-4">
                    <button className="text-red-600 text-xs font-semibold" onClick={() => removeHoliday(h.date)}>Remove</button>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>

      <Card title="Nightly rules engine" className="mt-6">
        <div className="flex items-center gap-3">
          <button className={btnCls} onClick={runEngine}>Run engine now</button>
          <span className="text-xs text-slate-500">Marks absences and warnings for working days without reports; also runs nightly and sends reminders.</span>
        </div>
        {engineMsg && <div className="text-xs text-slate-600 dark:text-slate-300 mt-3">{engineMsg}</div>}
      </Card>

      {error && <div className="text-sm text-red-600 mt-4">{error}</div>}
      {message && <div className="text-sm text-emerald-600 mt-4">{message}</div>}
    </Layout>
  );
}

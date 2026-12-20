/**
 * Admin daily team summary: one page listing everyone's work,
 * copy-ready for WhatsApp or email.
 */
import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { Card, btnCls, btnAltCls, Empty } from '../components/ui.jsx';

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function TeamSummary() {
  const [date, setDate] = useState(todayStr());
  const [summary, setSummary] = useState('');
  const [cached, setCached] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');

  const load = async (d) => {
    setErr(''); setLoading(true); setSummary('');
    try {
      const r = await api.get(`/features/team-summary/${d}`);
      setSummary(r.data.summary);
      setCached(r.data.cached);
    } catch (e) { setErr(errMsg(e)); } finally { setLoading(false); }
  };

  const generate = async () => {
    setErr(''); setLoading(true);
    try {
      const r = await api.post(`/features/team-summary/${date}`);
      setSummary(r.data.summary);
      setCached(false);
    } catch (e) { setErr(errMsg(e)); } finally { setLoading(false); }
  };

  useEffect(() => { load(date); }, [date]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(summary); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    catch { setErr('Clipboard unavailable.'); }
  };

  return (
    <Layout role="admin" title="Daily Team Summary">
      <div className="max-w-2xl mx-auto space-y-4">
        <Card>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase block mb-1">Date</span>
              <input type="date" className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900"
                value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} />
            </div>
            <button className={btnCls} onClick={generate} disabled={loading}>
              {loading ? 'Generating…' : 'Regenerate summary'}
            </button>
          </div>
          {cached && <div className="mt-2 text-xs text-slate-400">Showing cached summary. Click Regenerate to refresh.</div>}
        </Card>

        {err && <div className="text-sm text-red-600">{err}</div>}

        {summary ? (
          <Card title="Summary (copy for WhatsApp or email)">
            <pre className="whitespace-pre-wrap text-sm font-mono leading-relaxed text-slate-800 dark:text-slate-100">{summary}</pre>
            <div className="mt-3 flex gap-2">
              <button className={btnCls} onClick={copy}>{copied ? 'Copied ✓' : '📋 Copy'}</button>
              <button className={btnAltCls} onClick={() => { const a = document.createElement('a'); a.href = `data:text/plain,${encodeURIComponent(summary)}`; a.download = `team-summary-${date}.txt`; a.click(); }}>
                Download .txt
              </button>
            </div>
          </Card>
        ) : !loading && <Empty text="No reports submitted yet for this date." />}
      </div>
    </Layout>
  );
}

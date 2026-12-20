/**
 * Today's Report – single-column free-write textarea.
 * Line format:
 *   # ACE (AllCollegeEvent)   → project heading
 *   1. Fixed the bug          → numbered point (or plain text)
 *   * Reviewed PR             → WFH bullet
 * WFH notes are a second (smaller) textarea shown when the WFH toggle is on.
 * Both are parsed server-side into ordered work_items rows.
 */
import React, { useEffect, useMemo, useState } from 'react';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { queueReport } from '../offline.js';
import { Card, Field, inputCls, btnCls, btnAltCls, Badge, ReportCard, reportToText } from '../components/ui.jsx';
import { useToast } from '../components/Toast.jsx';

const todayStr = () => new Date().toISOString().slice(0, 10);

/** Mirror the server parser for the live preview. */
function parseText(main, wfh) {
  const items = [];
  for (const raw of String(main || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) items.push({ type: 'heading', text: line.replace(/^#+\s*/, '').trim() });
    else if (line.startsWith('*') || line.startsWith('-')) items.push({ type: 'bullet', text: line.replace(/^[*-]\s*/, '').trim() });
    else items.push({ type: 'numbered', text: line.replace(/^\d+[.)]\s*/, '').trim() });
  }
  for (const raw of String(wfh || '').split(/\r?\n/)) {
    const line = raw.trim().replace(/^[*-]\s*/, '');
    if (line) items.push({ type: 'bullet', text: line });
  }
  return items.filter((i) => i.text);
}

/** Rebuild textarea text from stored work items when prefilling an edit. */
function itemsToText(items) {
  const main = [], wfh = [];
  items.forEach((it) => {
    if (it.type === 'bullet') wfh.push(it.text);
    else if (it.type === 'heading') main.push(`# ${it.text}`);
    else main.push(it.text);
  });
  return { mainText: main.join('\n'), wfhText: wfh.join('\n') };
}

export default function TodayReport() {
  const { user } = useAuth();
  const toast = useToast();

  // ── form state ──
  const [loginTime, setLoginTime] = useState('09:00');
  const [logoutTime, setLogoutTime] = useState('18:30');
  const [wfhOn, setWfhOn] = useState(false);
  const [wfhStart, setWfhStart] = useState('');
  const [wfhEnd, setWfhEnd] = useState('');
  const [extraReason, setExtraReason] = useState('');
  const [mainText, setMainText] = useState('');
  const [wfhText, setWfhText] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false); // green flash on the save button
  const [officeEnd, setOfficeEnd] = useState('18:30');

  // ── templates picker ──
  const [templates, setTemplates] = useState([]);
  const [showTemplates, setShowTemplates] = useState(false);

  // ── prefill on mount ──
  useEffect(() => {
    // Admin-managed timing defaults
    api.get('/reports/defaults').then((r) => {
      setLoginTime(r.data.defaults.login_time || '09:00');
      setLogoutTime(r.data.defaults.logout_time || '18:30');
      setOfficeEnd(r.data.defaults.office_end || '18:30');
    }).catch(() => {});

    // Already-saved report for today (edit mode)
    api.get('/reports/my', { params: { start: todayStr(), end: todayStr() } }).then((r) => {
      const rep = r.data.reports[0];
      if (!rep) return;
      setLoginTime(rep.login_time || '09:00');
      setLogoutTime(rep.logout_time || '18:30');
      setWfhOn(rep.work_mode === 'WFH' || !!(rep.wfh_start && rep.wfh_end));
      setWfhStart(rep.wfh_start || '');
      setWfhEnd(rep.wfh_end || '');
      setExtraReason(rep.extra_reason || '');
      const { mainText: m, wfhText: w } = itemsToText(rep.items || []);
      setMainText(m);
      setWfhText(w);
    }).catch(() => {});

    // Saved templates for the picker
    api.get('/features/templates').then((r) => setTemplates(r.data.templates)).catch(() => {});
  }, []);

  // ── computed values ──
  const toMin = (t) => (t ? Number(t.split(':')[0]) * 60 + Number(t.split(':')[1] || 0) : 0);
  const spanH = (a, b) => { let m = toMin(b) - toMin(a); if (m < 0) m += 1440; return Math.round((m / 60) * 100) / 100; };
  const fmt = (t) => {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    const suffix = h < 12 ? 'AM' : 'PM';
    const h12 = h % 12 || 12;
    const hour = h < 20 ? String(h12).padStart(2, '0') : String(h12);
    return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
  };

  const calc = useMemo(() => {
    const office = loginTime && logoutTime ? spanH(loginTime, logoutTime) : 0;
    const wfhH = wfhOn && wfhStart && wfhEnd ? spanH(wfhStart, wfhEnd) : 0;
    const endMinNum = toMin(officeEnd);
    const past = logoutTime && toMin(logoutTime) > endMinNum ? (toMin(logoutTime) - endMinNum) / 60 : 0;
    const extra = Math.round((past + wfhH) * 100) / 100;
    // Late = login after office_start + 10 min grace; office_start defaults to 09:00
    const startMin = endMinNum - 9.5 * 60; // fall back to 09:00 relative calc
    const graceMin = 10;
    const late = loginTime && toMin(loginTime) > 9 * 60 + graceMin;
    const allItems = parseText(mainText, wfhOn ? wfhText : '');
    return {
      office, wfhH,
      total: Math.round((office + wfhH) * 100) / 100,
      extra, late, allItems,
      status: late ? 'Late' : extra > 0 ? 'Extra Hours' : wfhOn ? 'WFH' : 'Present',
    };
    void startMin;
  }, [loginTime, logoutTime, officeEnd, wfhOn, wfhStart, wfhEnd, mainText, wfhText]);

  const preview = useMemo(() => ({
    name: user?.name || '',
    dateDisplay: todayStr().split('-').reverse().join('/'),
    login: fmt(loginTime),
    logout: fmt(logoutTime),
    wfh: wfhOn && wfhStart && wfhEnd ? `${fmt(wfhStart)} to ${fmt(wfhEnd)}` : '',
    items: calc.allItems,
  }), [user, calc, loginTime, logoutTime, wfhOn, wfhStart, wfhEnd]);

  // ── save ──
  const save = async () => {
    setError(''); setMessage('');
    if (!calc.allItems.length) {
      toast.error('Write at least one work line before saving.');
      setError('Write at least one work line before saving.');
      return;
    }
    const payload = {
      date: todayStr(),
      login_time: loginTime,
      logout_time: logoutTime,
      wfh_start: wfhOn && wfhStart ? wfhStart : null,
      wfh_end: wfhOn && wfhEnd ? wfhEnd : null,
      work_mode: wfhOn ? 'WFH' : 'Office',
      extra_reason: extraReason,
      work_text: mainText,
      wfh_text: wfhOn ? wfhText : '',
    };
    if (!navigator.onLine) {
      const pending = queueReport(payload);
      window.dispatchEvent(new Event('wrp:queued'));
      toast.info(`Offline — queued (${pending} pending), will sync on reconnect.`);
      setMessage(`Offline — queued (${pending} pending), will sync on reconnect.`);
      return;
    }
    setBusy(true);
    setSaved(false);
    try {
      const res = await api.post('/reports', payload);
      toast.success(`Saved ✓  Status: ${res.data.status} · ${res.data.totals.total_hours}h`);
      setMessage(`Saved ✓  Status: ${res.data.status} · Total ${res.data.totals.total_hours}h · Extra ${res.data.totals.extra_hours}h`);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      if (!err.response) {
        const pending = queueReport(payload);
        window.dispatchEvent(new Event('wrp:queued'));
        toast.info(`Network unavailable. Report queued (${pending} pending).`);
        setMessage(`Network unavailable. Report queued (${pending} pending).`);
      } else {
        toast.error(errMsg(err));
        setError(errMsg(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(reportToText(preview));
      setMessage('Copied to clipboard.');
    } catch { setError('Clipboard unavailable.'); }
  };

  const statusColor = calc.status === 'Late' ? 'amber' : calc.status === 'Extra Hours' ? 'violet' : calc.status === 'WFH' ? 'blue' : 'green';
  const lineCount = mainText.split('\n').filter((l) => l.trim()).length + (wfhText.split('\n').filter((l) => l.trim()).length);

  // ── render ──
  return (
    <Layout role="employee" title="Today's Report">
      <div className="max-w-2xl mx-auto space-y-4">

        {/* ── Times & WFH toggle ── */}
        <Card>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Name</span>
              <div className="mt-1 rounded-lg border border-slate-200 dark:border-slate-600 px-3 py-2.5 bg-slate-50 dark:bg-slate-800 text-sm font-semibold">
                {user?.name || '—'}
              </div>
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Date</span>
              <div className="mt-1 rounded-lg border border-slate-200 dark:border-slate-600 px-3 py-2.5 bg-slate-50 dark:bg-slate-800 text-sm">
                {todayStr().split('-').reverse().join('/')}
              </div>
            </div>
            <Field label="Login time">
              <input type="time" className={inputCls} value={loginTime} onChange={(e) => setLoginTime(e.target.value)} />
            </Field>
            <Field label="Logout time">
              <input type="time" className={inputCls} value={logoutTime} onChange={(e) => setLogoutTime(e.target.value)} />
            </Field>
          </div>

          {/* WFH toggle */}
          <label className="mt-4 flex items-center gap-3 text-sm font-semibold cursor-pointer select-none">
            <span className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${wfhOn ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${wfhOn ? 'translate-x-6' : 'translate-x-1'}`} />
              <input type="checkbox" className="sr-only" checked={wfhOn} onChange={(e) => setWfhOn(e.target.checked)} />
            </span>
            Work From Home today
          </label>
          {wfhOn && (
            <div className="mt-3 grid grid-cols-2 gap-4">
              <Field label="WFH start"><input type="time" className={inputCls} value={wfhStart} onChange={(e) => setWfhStart(e.target.value)} /></Field>
              <Field label="WFH end"><input type="time" className={inputCls} value={wfhEnd} onChange={(e) => setWfhEnd(e.target.value)} /></Field>
            </div>
          )}

          {/* Live status bar */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge color={statusColor}>{calc.status}</Badge>
            <Badge color="slate">{calc.total}h total</Badge>
            {calc.extra > 0 && <Badge color="violet">{calc.extra}h extra</Badge>}
            {calc.wfhH > 0 && <Badge color="blue">{calc.wfhH}h WFH</Badge>}
          </div>
        </Card>

        {/* ── Work Report textarea ── */}
        <Card title="Work Report">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Write one task per line.{' '}
              <code className="bg-slate-100 dark:bg-slate-700 px-1 rounded">#</code> heading ·{' '}
              <code className="bg-slate-100 dark:bg-slate-700 px-1 rounded">*</code> bullet · plain text = numbered.
              Paste freely.
            </p>
            {templates.length > 0 && (
              <button type="button" className={btnAltCls} onClick={() => setShowTemplates((v) => !v)}>
                📋 Templates
              </button>
            )}
          </div>

          {/* Template picker */}
          {showTemplates && (
            <div className="mb-3 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden text-sm">
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-700 border-b border-slate-100 dark:border-slate-700 last:border-0"
                  onClick={() => {
                    setMainText((prev) => (prev.trim() ? prev.trimEnd() + '\n\n' + t.content : t.content));
                    setShowTemplates(false);
                  }}
                >
                  <div className="font-semibold">{t.name} {!t.user_id && <span className="text-xs text-blue-500 ml-1">[global]</span>}</div>
                  <div className="text-xs text-slate-400 mt-0.5 truncate">{t.content.split('\n')[0]}</div>
                </button>
              ))}
            </div>
          )}

          <textarea
            className={`${inputCls} resize-none font-mono text-sm leading-relaxed`}
            rows={10}
            placeholder={'# ACE (AllCollegeEvent)\nTested conference bug fixes in the submit paper flow.\nReviewed hackathon portal flow and did smoke testing.'}
            value={mainText}
            onChange={(e) => setMainText(e.target.value)}
            autoFocus
          />
          <div className="mt-1 text-right text-xs text-slate-400">{lineCount} lines</div>
        </Card>

        {/* ── WFH notes ── */}
        {wfhOn && (
          <Card title="WFH notes">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Evening / WFH work (shown as bullet points in the report).</p>
            <textarea
              className={`${inputCls} resize-none font-mono text-sm leading-relaxed`}
              rows={4}
              placeholder={'Noted changes for fixing the Create Hackathon page.\nCleaned up stale branches.'}
              value={wfhText}
              onChange={(e) => setWfhText(e.target.value)}
            />
          </Card>
        )}

        {/* ── Extra hours reason ── */}
        {calc.extra > 0 && (
          <Card title={`Extra hours: ${calc.extra}h`}>
            <Field label="Reason (optional)">
              <input className={inputCls} placeholder="e.g. production release verification"
                value={extraReason} onChange={(e) => setExtraReason(e.target.value)} />
            </Field>
          </Card>
        )}

        {/* ── Collapsible preview ── */}
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-blue-600 dark:text-blue-400 select-none py-1">
            Preview report layout ▾
          </summary>
          <div className="mt-2">
            <ReportCard
              name={preview.name}
              dateDisplay={preview.dateDisplay}
              login={preview.login}
              logout={preview.logout}
              wfh={preview.wfh}
              items={calc.allItems.length ? calc.allItems : [{ type: 'numbered', text: 'Your work points will appear here.' }]}
              status={<Badge color={statusColor}>{calc.status}</Badge>}
              extra={<div className="text-xs text-slate-500 mt-1">Total {calc.total}h · Extra {calc.extra}h{extraReason ? ` · ${extraReason}` : ''}</div>}
            />
            <button type="button" className={`${btnAltCls} mt-2 text-xs`} onClick={copyText}>📋 Copy as text</button>
          </div>
        </details>

        {/* ── Feedback ── */}
        {error && (
          <div className="text-sm text-red-700 bg-red-50 dark:bg-red-900/40 dark:text-red-300 border border-red-200 rounded-lg px-4 py-3">{error}</div>
        )}
        {message && (
          <div className="text-sm text-emerald-700 bg-emerald-50 dark:bg-emerald-900/40 dark:text-emerald-300 border border-emerald-200 rounded-lg px-4 py-3">{message}</div>
        )}

        <div className="pb-6">
          <button className={`${saved ? 'bg-emerald-600 hover:bg-emerald-700' : btnCls.replace('bg-blue-600','bg-blue-600')} rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-base py-4 w-full transition-colors`} disabled={busy} onClick={save}>
            {busy ? 'Saving…' : saved ? '✓ Saved!' : "Save today's report"}
          </button>
          <div className="mt-2 text-center text-xs text-slate-400">Editable until midnight</div>
        </div>
      </div>
    </Layout>
  );
}

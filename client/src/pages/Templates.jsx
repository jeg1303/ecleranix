/**
 * Employee report templates: save a project heading + default text,
 * pick it with one tap on the Today's Report page.
 */
import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { Card, Field, inputCls, btnCls, btnAltCls, Empty, Table } from '../components/ui.jsx';

export default function Templates() {
  const [templates, setTemplates] = useState([]);
  const [form, setForm] = useState({ name: '', content: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = () => api.get('/features/templates').then((r) => setTemplates(r.data.templates)).catch(() => {});
  useEffect(load, []);

  const save = async (e) => {
    e.preventDefault(); setMsg(''); setErr('');
    try {
      await api.post('/features/templates', form);
      setMsg('Template saved.');
      setForm({ name: '', content: '' });
      load();
    } catch (ex) { setErr(errMsg(ex)); }
  };

  const del = async (id) => {
    await api.delete(`/features/templates/${id}`).catch(() => {});
    load();
  };

  return (
    <Layout role="employee" title="Report Templates">
      <div className="max-w-2xl mx-auto space-y-4">
        <Card title="New template">
          <form onSubmit={save} className="space-y-3">
            <Field label="Name (e.g. ACE (AllCollegeEvent))">
              <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={100} />
            </Field>
            <Field label="Default content">
              <textarea className={`${inputCls} resize-none font-mono`} rows={5} value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                placeholder={'# ACE (AllCollegeEvent)\nTested the submit paper flow.\nReviewed hackathon portal.'} required />
            </Field>
            {err && <div className="text-sm text-red-600">{err}</div>}
            {msg && <div className="text-sm text-emerald-600">{msg}</div>}
            <button className={btnCls}>Save template</button>
          </form>
        </Card>

        <Card title="Saved templates">
          {templates.length === 0 ? (
            <Empty text="No templates yet. Save your most-used project headings to pick them with one tap." />
          ) : (
            <div className="space-y-3">
              {templates.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                  <div className="flex justify-between items-start gap-2">
                    <div className="font-semibold">{t.name} {!t.user_id && <span className="text-xs text-blue-600 ml-1">[global]</span>}</div>
                    {t.user_id && <button className="text-xs text-red-500 font-semibold shrink-0" onClick={() => del(t.id)}>Remove</button>}
                  </div>
                  <pre className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono whitespace-pre-wrap">{t.content}</pre>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </Layout>
  );
}

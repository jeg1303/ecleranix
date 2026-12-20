import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api.js';
import { Field, inputCls, btnCls, Card } from '../components/ui.jsx';

export default function Setup() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await api.post('/auth/setup', form);
      navigate('/admin/login');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-6">
          <div className="text-lg font-bold">Employee Work Report Portal</div>
          <div className="text-sm text-slate-500 mt-1">First-run setup</div>
        </div>
        <Card>
          <p className="text-sm text-slate-500 mb-4">
            The database starts empty. Create the single admin account now; afterwards add employees from the Admin console.
          </p>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Admin name">
              <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
            </Field>
            <Field label="Admin email">
              <input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </Field>
            <Field label="Password (min 6 characters)">
              <input type="password" className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={6} />
            </Field>
            {error && <div className="text-sm text-red-600">{error}</div>}
            <button className={`${btnCls} w-full`} disabled={busy}>{busy ? 'Creating admin...' : 'Create admin account'}</button>
          </form>
        </Card>
      </div>
    </div>
  );
}

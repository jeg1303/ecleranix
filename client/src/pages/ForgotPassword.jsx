import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api.js';
import { Card, Field, inputCls, btnCls, btnAltCls } from '../components/ui.jsx';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [stage, setStage] = useState('request'); // request | confirm
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const requestCode = async (e) => {
    e.preventDefault();
    setError(''); setInfo(''); setBusy(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setInfo(res.data.message || 'Recovery code generated.');
      setStage('confirm');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    setError(''); setInfo(''); setBusy(true);
    try {
      const res = await api.post('/auth/reset-password', { email, code, newPassword });
      setInfo(res.data.message || 'Password updated.');
      setTimeout(() => navigate('/admin/login'), 1200);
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
          <div className="text-lg font-bold">Admin password recovery</div>
          <div className="text-sm text-slate-500 mt-1">Recover access to the Admin console</div>
        </div>
        <Card>
          {stage === 'request' ? (
            <form onSubmit={requestCode} className="space-y-4">
              <Field label="Admin email">
                <input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
              </Field>
              <p className="text-xs text-slate-500">
                A recovery code valid for 30 minutes will be printed to the API server console. On hosted deployments, check the server logs for the line starting with <code>[admin-recovery]</code>.
              </p>
              {error && <div className="text-sm text-red-600">{error}</div>}
              <button className={`${btnCls} w-full`} disabled={busy}>{busy ? 'Generating code...' : 'Send recovery code'}</button>
            </form>
          ) : (
            <form onSubmit={resetPassword} className="space-y-4">
              <Field label="Admin email">
                <input type="email" className={`${inputCls} bg-slate-100 dark:bg-slate-700`} value={email} readOnly />
              </Field>
              <Field label="Recovery code (from server console)">
                <input className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} required autoFocus />
              </Field>
              <Field label="New password (min 6 characters)">
                <input type="password" className={inputCls} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6} />
              </Field>
              {error && <div className="text-sm text-red-600">{error}</div>}
              {info && <div className="text-sm text-emerald-600">{info}</div>}
              <button className={`${btnCls} w-full`} disabled={busy}>{busy ? 'Updating...' : 'Set new password'}</button>
            </form>
          )}
          <div className="mt-4">
            <button type="button" className={btnAltCls} onClick={() => navigate('/admin/login')}>Back to admin login</button>
            <div className="text-center text-xs text-slate-500 mt-3">
              Employee? <Link className="text-blue-600 font-semibold" to="/login">Employee login</Link>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import api, { errMsg } from '../api.js';
import { Field, inputCls, btnCls } from '../components/ui.jsx';

export default function Login({ portal }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    api.get('/auth/setup-required').then((r) => setSetupRequired(r.data.setupRequired)).catch(() => {});
  }, []);

  const isAdmin = portal === 'admin';

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login(email, password, portal);
      navigate(user.role === 'admin' ? '/admin' : '/employee', { replace: true });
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
          <div className="text-sm text-slate-500 mt-1">{isAdmin ? 'Admin Console' : 'Employee Portal'}</div>
        </div>
        {setupRequired && (
          <div className="mb-4 text-sm text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/40 border border-blue-200 rounded-lg px-3 py-2">
            First run detected. <Link className="font-semibold underline" to="/setup">Create the admin account</Link> to get started.
          </div>
        )}
        <form onSubmit={submit} className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 p-6 space-y-4">
          <Field label="Email">
            <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </Field>
          <Field label="Password">
            <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          {error && <div className="text-sm text-red-600 bg-red-50 dark:bg-red-900/40 dark:text-red-300 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
          <button className={`${btnCls} w-full`} disabled={busy}>
            {busy ? 'Signing in...' : isAdmin ? 'Sign in as Admin' : 'Sign in as Employee'}
          </button>
          <div className="text-center text-xs text-slate-500">
            {isAdmin ? (
              <>
                Forgot password? <Link className="text-blue-600 font-semibold" to="/admin/forgot">Recover admin access</Link>
                <br />Employee? <Link className="text-blue-600 font-semibold" to="/login">Employee login</Link>
              </>
            ) : (
              <>
                Admin? <Link className="text-blue-600 font-semibold" to="/admin/login">Admin login</Link>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { Card, Table, Badge, Field, inputCls, btnCls, btnAltCls } from '../components/ui.jsx';

const emptyForm = { name: '', email: '', password: '' };

export default function ManageEmployees() {
  const [employees, setEmployees] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = () => api.get('/admin/employees').then((r) => setEmployees(r.data.employees)).catch(() => {});
  useEffect(() => { load(); }, []);

  const notify = (m) => { setMessage(m); setError(''); };

  const create = async (e) => {
    e.preventDefault();
    setError(''); setMessage('');
    try {
      await api.post('/admin/employees', form);
      notify(`Employee ${form.name} created.`);
      setForm(emptyForm);
      load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const saveEdit = async () => {
    try {
      await api.put(`/admin/employees/${editing.id}`, editing);
      notify(`Employee ${editing.name} updated.`);
      setEditing(null);
      load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const toggleActive = async (emp) => {
    try {
      await api.put(`/admin/employees/${emp.id}`, { active: emp.active ? 0 : 1 });
      notify(`${emp.name} ${emp.active ? 'deactivated' : 'reactivated'}.`);
      load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const resetPassword = async (emp) => {
    const newPassword = window.prompt(`New password for ${emp.name} (min 6 chars):`);
    if (!newPassword) return;
    try {
      await api.post(`/admin/employees/${emp.id}/reset-password`, { newPassword });
      notify(`Password reset for ${emp.name}.`);
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const deleteEmployee = async (emp) => {
    const confirmed = window.confirm(
      `⚠️ PERMANENTLY DELETE ${emp.name}?\n\n` +
      `This will:\n` +
      `• Delete the employee account\n` +
      `• Remove all their reports and data\n` +
      `• This action CANNOT be undone\n\n` +
      `Type "${emp.name}" to confirm deletion:`
    );
    
    if (!confirmed) return;
    
    const verification = window.prompt(`Type "${emp.name}" to confirm deletion:`);
    if (verification !== emp.name) {
      setError('Deletion cancelled - name did not match');
      return;
    }

    try {
      await api.delete(`/admin/employees/${emp.id}`);
      notify(`Employee ${emp.name} has been permanently deleted.`);
      load();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  return (
    <Layout role="admin" title="Manage Employees">
      <div className="grid lg:grid-cols-3 gap-6">
        <Card title="Add employee">
          <form onSubmit={create} className="space-y-3">
            <Field label="Name"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label="Email"><input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Field>
            <Field label="Initial password">
              <input className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Defaults to Welcome@123" />
            </Field>
            <button className={btnCls}>Create employee</button>
          </form>
        </Card>

        <Card title="Employees" className="lg:col-span-2">
          {message && <div className="text-sm text-emerald-700 mb-3">{message}</div>}
          {error && <div className="text-sm text-red-600 mb-3">{error}</div>}
          <Table head={['Name', 'Email', 'Status', 'Warnings', 'Actions']}>
            {employees.map((emp) => (
              <tr key={emp.id}>
                <td className="py-2 pr-4 font-semibold">
                  {editing && editing.id === emp.id ? (
                    <input className={inputCls} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                  ) : (
                    emp.name
                  )}
                </td>
                <td className="py-2 pr-4">
                  {editing && editing.id === emp.id ? (
                    <input className={inputCls} value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} />
                  ) : (
                    emp.email
                  )}
                </td>
                <td className="py-2 pr-4"><Badge color={emp.active ? 'green' : 'red'}>{emp.active ? 'Active' : 'Inactive'}</Badge></td>
                <td className="py-2 pr-4">{emp.warning_count ? <Badge color="red">{emp.warning_count}</Badge> : 0}</td>
                <td className="py-2 pr-4">
                  {editing && editing.id === emp.id ? (
                    <span className="flex gap-2">
                      <button className={btnCls} onClick={saveEdit}>Save</button>
                      <button className={btnAltCls} onClick={() => setEditing(null)}>Cancel</button>
                    </span>
                  ) : (
                    <span className="flex flex-wrap gap-2">
                      <button className={btnAltCls} onClick={() => setEditing({ ...emp })}>Edit</button>
                      <button className={btnAltCls} onClick={() => toggleActive(emp)}>{emp.active ? 'Deactivate' : 'Activate'}</button>
                      <button className={btnAltCls} onClick={() => resetPassword(emp)}>Reset password</button>
                      <button 
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-900/30 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-700 transition-colors"
                        onClick={() => deleteEmployee(emp)}
                      >
                        🗑 Delete
                      </button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
    </Layout>
  );
}

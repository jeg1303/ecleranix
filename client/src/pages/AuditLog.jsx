import React, { useEffect, useState } from 'react';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { Card, Table, Badge } from '../components/ui.jsx';

export default function AuditLog() {
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/audit').then((r) => setLogs(r.data.auditLogs)).catch((e) => setError(errMsg(e)));
  }, []);

  const colorFor = (action) => {
    if (action.startsWith('report')) return 'blue';
    if (action.startsWith('employee') || action.startsWith('leave')) return 'violet';
    if (action.startsWith('engine') || action.startsWith('seed')) return 'amber';
    return 'slate';
  };

  return (
    <Layout role="admin" title="Audit Log">
      {error && <div className="text-red-600 text-sm mb-4">{error}</div>}
      <Card title="All report edits and admin actions">
        <Table head={['When', 'Actor', 'Action', 'Entity', 'ID', 'Details']}>
          {logs.map((l) => (
            <tr key={l.id}>
              <td className="py-2 pr-4 text-xs text-slate-500 whitespace-nowrap">{l.created_at}</td>
              <td className="py-2 pr-4">{l.actor_email}</td>
              <td className="py-2 pr-4"><Badge color={colorFor(l.action)}>{l.action}</Badge></td>
              <td className="py-2 pr-4">{l.entity}</td>
              <td className="py-2 pr-4">{l.entity_id ?? '-'}</td>
              <td className="py-2 pr-4 text-xs text-slate-500 max-w-md">
                {l.before_json && <div><span className="font-semibold">before:</span> <code className="break-all">{l.before_json.slice(0, 160)}</code></div>}
                {l.after_json && <div><span className="font-semibold">after:</span> <code className="break-all">{l.after_json.slice(0, 160)}</code></div>}
              </td>
            </tr>
          ))}
          {logs.length === 0 && <tr><td colSpan={6} className="py-3 text-sm text-slate-500">No audit entries yet.</td></tr>}
        </Table>
      </Card>
    </Layout>
  );
}

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout.jsx';
import api, { errMsg } from '../api.js';
import { Stat, Card, Table, statusBadge, levelBadge, Empty } from '../components/ui.jsx';
import { CardSkeleton, Skeleton } from '../components/Skeleton.jsx';

export default function EmployeeHome() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/reports/my/summary?type=week')
      .then((r) => setData(r.data))
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false));
  }, []);

  const s = data?.summary || {};
  const submittedToday = !!data?.today?.report;

  return (
    <Layout role="employee" title="My Week at a Glance">
      {error && <div className="text-red-600 text-sm mb-4">{error}</div>}

      {loading ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                <Skeleton lines={2} />
              </div>
            ))}
          </div>
          <CardSkeleton rows={6} />
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <Stat label="Today's report" value={submittedToday ? 'Submitted' : 'Not yet'} tone={submittedToday ? 'green' : 'amber'} />
            <Stat label="Working days" value={s.workingDays ?? '-'} />
            <Stat label="Total hours" value={s.totalHours ?? '-'} tone="blue" />
            <Stat label="Extra hours" value={s.extraHours ?? '-'} tone="violet" />
            <Stat label="WFH days" value={s.wfh ?? '-'} tone="blue" />
            <Stat label="Late" value={s.late ?? '-'} tone="amber" />
            <Stat label="Absent" value={s.absent ?? '-'} tone="red" />
            <Stat label="Warnings" value={s.warnings ?? '-'} tone={s.warnings ? 'red' : 'slate'} />
          </div>

          <Card
            title="Quick actions"
            actions={
              <Link to="/employee/reports" className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                All reports →
              </Link>
            }
          >
            <div className="grid md:grid-cols-2 gap-3">
              <Link to="/employee/report" className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
                <span className="text-3xl">📝</span>
                <div>
                  <div className="font-semibold">Submit today's report</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Fill work + timings</div>
                </div>
              </Link>
              <Link to="/employee/feed" className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
                <span className="text-3xl">💬</span>
                <div>
                  <div className="font-semibold">Team work feed</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">See everyone's reports</div>
                </div>
              </Link>
              <Link to="/employee/templates" className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
                <span className="text-3xl">📋</span>
                <div>
                  <div className="font-semibold">Manage templates</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Save frequently used work items</div>
                </div>
              </Link>
              <Link to="/employee/profile" className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
                <span className="text-3xl">👤</span>
                <div>
                  <div className="font-semibold">Profile & password</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Change password, view feedback</div>
                </div>
              </Link>
            </div>
          </Card>

          {data?.days && data.days.length > 0 && (
            <Card title="This week" className="mt-6">
              <Table
                cols={['Date', 'Status', 'Hours', 'Work mode']}
                rows={data.days.map((d) => [
                  d.dateDisplay,
                  statusBadge[d.status] || d.status,
                  d.totalHours ?? '-',
                  d.workMode || '-',
                ])}
              />
            </Card>
          )}

          {data?.warnings && data.warnings.length > 0 && (
            <Card title="Warnings" className="mt-6">
              <Table
                cols={['Date', 'Level']}
                rows={data.warnings.map((w) => [w.date, levelBadge[w.level] || w.level])}
              />
            </Card>
          )}
        </>
      )}
    </Layout>
  );
}

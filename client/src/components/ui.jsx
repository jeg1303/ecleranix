import React from 'react';

export function Card({ title, children, className = '' }) {
  return (
    <div className={`bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 p-4 ${className}`}>
      {title && <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wide">{title}</h3>}
      {children}
    </div>
  );
}

export function Stat({ label, value, tone = 'slate', hint }) {
  const tones = {
    slate: 'text-slate-800 dark:text-slate-100', green: 'text-emerald-600 dark:text-emerald-400', red: 'text-red-600 dark:text-red-400',
    amber: 'text-amber-600 dark:text-amber-400', blue: 'text-blue-600 dark:text-blue-400', violet: 'text-violet-600 dark:text-violet-400',
  };
  return (
    <Card>
      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{label}</div>
      <div className={`text-2xl font-bold mt-1 ${tones[tone]}`}>{value}</div>
      {hint && <div className="text-xs text-slate-400 mt-1">{hint}</div>}
    </Card>
  );
}

export function Badge({ children, color = 'slate' }) {
  const map = {
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
    green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300',
    red: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300',
    blue: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
    violet: 'bg-violet-100 text-violet-700 dark:bg-violet-900 dark:text-violet-300',
  };
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${map[color]}`}>{children}</span>;
}

export const statusBadge = {
  Present: <Badge color="green">Present</Badge>,
  Late: <Badge color="amber">Late</Badge>,
  Absent: <Badge color="red">Absent</Badge>,
  'Extra Hours': <Badge color="violet">Extra Hours</Badge>,
  WFH: <Badge color="blue">WFH</Badge>,
};

export const levelBadge = {
  warning: <Badge color="amber">Warning</Badge>,
  final_warning: <Badge color="red">Final Warning</Badge>,
  escalated: <Badge color="red">Escalated to Admin</Badge>,
};

export function Empty({ text = 'Nothing here yet.' }) {
  return <div className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">{text}</div>;
}

export function Table({ head, children }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
            {head.map((h) => (
              <th key={h} className="py-2 pr-4 font-semibold whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-700">{children}</tbody>
      </table>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

export const inputCls = 'w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-base bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-400';
export const btnCls = 'rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-base font-semibold px-5 py-3 disabled:opacity-50';
export const btnAltCls = 'rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-sm font-semibold px-3 py-2';

export function timeDisplay(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 || 12;
  const hourText = h < 20 ? String(h12).padStart(2, '0') : String(h12);
  return `${hourText}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function dateDisplay(ymd) {
  return ymd ? ymd.split('-').reverse().join('/') : '';
}

/** Renders one report in the exact report layout (used everywhere). */
export function ReportCard({ name, dateDisplay, login, logout, wfh, status, items, extra }) {
  let n = 0;
  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm p-4 text-sm text-slate-800 dark:text-slate-100">
      <div className="flex flex-wrap justify-between items-start gap-2">
        <div className="space-y-0.5">
          <div><span className="font-semibold">Name:</span> {name}</div>
          <div><span className="font-semibold">Date:</span> {dateDisplay}</div>
          <div><span className="font-semibold">Login Time:</span> {login || '-'}</div>
          <div><span className="font-semibold">Logout Time:</span> {logout || '-'}</div>
          {wfh ? <div><span className="font-semibold">WFH:</span> {wfh}</div> : null}
          {extra}
        </div>
        {status}
      </div>
      <div className="mt-3 font-bold">Work Report</div>
      <ol className="mt-1 space-y-1">
        {(items || []).map((it, i) => {
          if (it.type === 'heading') return <li key={i} className="font-bold text-slate-900 dark:text-slate-100 pt-1">{it.text}</li>;
          if (it.type === 'numbered') { n += 1; return <li key={i} className="pl-2">{n}. {it.text}</li>; }
          return <li key={i} className="pl-4">• {it.text}</li>;
        })}
      </ol>
    </div>
  );
}

/** Plain-text rendering (report layout) used by Copy-as-text. */
export function reportToText({ name, dateDisplay, login, logout, wfh, items }) {
  const lines = [
    `Name: ${name}`,
    `Date: ${dateDisplay}`,
    `Login Time: ${login || '-'}`,
    `Logout Time: ${logout || '-'}`,
  ];
  if (wfh) lines.push(`WFH: ${wfh}`);
  lines.push('Work Report');
  let n = 0;
  let inWfh = false;
  for (const it of items || []) {
    if (it.type === 'heading') { lines.push(it.text); continue; }
    if (it.type === 'numbered') { n += 1; lines.push(`${n}. ${it.text}`); continue; }
    if (!inWfh) { lines.push('WFH'); inWfh = true; }
    lines.push(`* ${it.text}`);
  }
  return lines.join('\n');
}

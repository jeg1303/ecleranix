import React from 'react';

export function Card({ title, children, className = '', actions }) {
  return (
    <div className={`bg-white dark:bg-slate-800 rounded-xl shadow-md border-2 border-slate-200 dark:border-slate-700 p-5 ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between mb-3">
          {title && <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wide">{title}</h3>}
          {actions && <div>{actions}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

export function Stat({ label, value, tone = 'slate', hint }) {
  const tones = {
    slate: 'text-slate-900 dark:text-slate-100', 
    green: 'text-emerald-700 dark:text-emerald-400', 
    red: 'text-red-700 dark:text-red-400',
    amber: 'text-amber-700 dark:text-amber-400', 
    blue: 'text-blue-700 dark:text-blue-400', 
    violet: 'text-violet-700 dark:text-violet-400',
  };
  return (
    <Card className="transition-transform hover:scale-105">
      <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">{label}</div>
      <div className={`text-2xl font-black mt-2 ${tones[tone]}`}>{value}</div>
      {hint && <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">{hint}</div>}
    </Card>
  );
}

export function Badge({ children, color = 'slate' }) {
  const map = {
    slate: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200',
    green: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300',
    red: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300',
    blue: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
    violet: 'bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-300',
  };
  return <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${map[color]}`}>{children}</span>;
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
  return <div className="text-sm text-slate-600 dark:text-slate-400 py-6 text-center">{text}</div>;
}

// Table supports two call styles:
//   <Table head={[...]}>{rows as <tr> children}</Table>
//   <Table cols={[...]} rows={[[cell,cell,...], ...]} />
export function Table({ head, cols, rows, children }) {
  const headers = head || cols || [];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase text-slate-700 dark:text-slate-300 border-b-2 border-slate-300 dark:border-slate-700">
            {headers.map((h, i) => (
              <th key={i} className="py-2 pr-4 font-bold whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
          {rows
            ? rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="py-2 pr-4">{cell}</td>
                  ))}
                </tr>
              ))
            : children}
        </tbody>
      </table>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-slate-900 dark:text-slate-200 uppercase tracking-wide">{label}</span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

export const inputCls =
  'w-full rounded-lg border-2 border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-800 transition-all';

export const btnCls =
  'rounded-lg bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold text-sm px-4 py-2 shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all transform hover:scale-[1.02] active:scale-[0.98]';

export const btnAltCls =
  'rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-slate-100 font-semibold text-xs px-3 py-1.5 border border-slate-300 dark:border-slate-600 transition-all';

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
    <div className="bg-white dark:bg-slate-800 rounded-xl border-2 border-slate-200 dark:border-slate-700 shadow-md p-4 text-sm text-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap justify-between items-start gap-2">
        <div className="space-y-0.5">
          <div><span className="font-bold">Name:</span> {name}</div>
          <div><span className="font-bold">Date:</span> {dateDisplay}</div>
          <div><span className="font-bold">Login Time:</span> {login || '-'}</div>
          <div><span className="font-bold">Logout Time:</span> {logout || '-'}</div>
          {wfh ? <div><span className="font-bold">WFH:</span> {wfh}</div> : null}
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

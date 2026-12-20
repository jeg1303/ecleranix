/**
 * Colour-coded month-grid calendar. Renders a mini-calendar for the
 * month containing `ref` date and colour-codes each working day by status.
 * Days are clickable to show the work items in a popover.
 */
import React, { useState } from 'react';

const STATUS_COLORS = {
  Present:       'bg-emerald-500 text-white',
  Late:          'bg-amber-400 text-white',
  'Extra Hours': 'bg-violet-500 text-white',
  WFH:           'bg-blue-500 text-white',
  Absent:        'bg-red-500 text-white',
  Holiday:       'bg-slate-300 dark:bg-slate-600 text-slate-600 dark:text-slate-200',
  Weekend:       'bg-slate-100 dark:bg-slate-800 text-slate-300',
};

function ymd(d) {
  return d.toISOString().slice(0, 10);
}

export default function CalendarView({ days, refDate }) {
  const [selected, setSelected] = useState(null);

  const ref = refDate ? new Date(refDate + 'T00:00:00') : new Date();
  const year = ref.getFullYear();
  const month = ref.getMonth();

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDow = (firstDay.getDay() + 6) % 7; // Mon = 0
  const totalDays = lastDay.getDate();

  // Index days by date string for O(1) lookup
  const byDate = {};
  for (const d of days || []) byDate[d.date] = d;

  const cells = [];
  // leading empty cells
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= totalDays; d++) {
    const date = ymd(new Date(year, month, d));
    const dow = (new Date(year, month, d).getDay() + 6) % 7;
    const isWeekend = dow >= 5;
    cells.push({ d, date, isWeekend, day: byDate[date] || null });
  }

  const selectedDay = selected ? byDate[selected] : null;

  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const monthLabel = firstDay.toLocaleString('default', { month: 'long', year: 'numeric' });

  return (
    <div>
      <div className="font-semibold text-sm text-slate-700 dark:text-slate-200 mb-3">{monthLabel}</div>

      {/* Legend */}
      <div className="flex flex-wrap gap-2 mb-3 text-xs">
        {Object.entries(STATUS_COLORS).filter(([k]) => k !== 'Weekend' && k !== 'Holiday').map(([label, cls]) => (
          <span key={label} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${cls}`}>{label}</span>
        ))}
      </div>

      {/* Grid header */}
      <div className="grid grid-cols-7 gap-1 mb-1">
        {DOW.map((d) => (
          <div key={d} className="text-center text-xs font-semibold text-slate-500 dark:text-slate-400">{d}</div>
        ))}
      </div>

      {/* Grid cells */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          if (!cell) return <div key={idx} />;
          const { d, date, isWeekend, day } = cell;
          let cls = STATUS_COLORS[isWeekend ? 'Weekend' : (day ? day.status : 'Holiday')];
          const isSelected = selected === date;
          return (
            <button
              key={date}
              onClick={() => setSelected(isSelected ? null : date)}
              className={`rounded-lg aspect-square flex items-center justify-center text-xs font-semibold transition-all
                ${cls} ${isSelected ? 'ring-2 ring-offset-1 ring-blue-400' : ''}
                ${!isWeekend && !day ? 'opacity-40' : ''}`}
              title={day ? `${day.status} · ${day.totalHours ?? '-'}h` : isWeekend ? 'Weekend' : ''}
            >
              {d}
            </button>
          );
        })}
      </div>

      {/* Popover for selected day */}
      {selectedDay && (
        <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-sm bg-white dark:bg-slate-800">
          <div className="flex items-center gap-2 mb-2">
            <span className="font-mono font-semibold">{selectedDay.dateDisplay}</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[selectedDay.status] || ''}`}>{selectedDay.status}</span>
            {selectedDay.login && <span className="text-slate-500">{selectedDay.login} → {selectedDay.logout || '?'}</span>}
          </div>
          {selectedDay.wfh && <div className="text-slate-500 text-xs mb-1">WFH: {selectedDay.wfh}</div>}
          {(selectedDay.items || []).length > 0 && (
            <ol className="space-y-0.5 text-slate-700 dark:text-slate-300">
              {selectedDay.items.map((it, i) => (
                <li key={i} className={it.type === 'heading' ? 'font-bold pt-1' : 'ml-2'}>
                  {it.type === 'heading' ? it.text : it.type === 'bullet' ? `• ${it.text}` : `${i + 1}. ${it.text}`}
                </li>
              ))}
            </ol>
          )}
          {(!selectedDay.items || !selectedDay.items.length) && selectedDay.status === 'Absent' && (
            <div className="text-red-500">No report submitted.</div>
          )}
        </div>
      )}
    </div>
  );
}

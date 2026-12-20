const pad = (n) => String(n).padStart(2, '0');

function ymd(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function todayYmd() {
  return ymd(new Date());
}

function addDays(s, n) {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

function eachDay(start, end) {
  const out = [];
  let cur = start;
  while (cur <= end) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

function isWeekend(s) {
  const w = parseYmd(s).getDay();
  return w === 0 || w === 6;
}

function monthStart(s) {
  return s.slice(0, 7) + '-01';
}

function monthEnd(s) {
  const [y, m] = s.split('-').map(Number);
  const firstOfNext = new Date(y, m, 1);
  return ymd(new Date(firstOfNext.getTime() - 24 * 60 * 60 * 1000));
}

function monthLabel(s) {
  return s.slice(0, 7);
}

function weekStart(s) {
  const d = parseYmd(s);
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  return addDays(s, -dow);
}

module.exports = {
  ymd,
  parseYmd,
  todayYmd,
  addDays,
  eachDay,
  isWeekend,
  monthStart,
  monthEnd,
  monthLabel,
  weekStart,
};

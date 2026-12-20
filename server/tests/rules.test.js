const test = require('node:test');
const assert = require('node:assert');
const {
  computeTotals,
  extraHours,
  isLateLogin,
  isEarlyLogout,
  statusFor,
  classifyDay,
  warningLevelFor,
  isWorkingDay,
  timeDisplay,
  dateDisplay,
} = require('../src/services/rules');

const S = { office_start: '09:00', office_end: '18:30', grace_minutes: 10, weekly_offs: [0, 6] };
const OFFS = new Set([0, 6]); // Sun + Sat

test('office hours come from login to logout span', () => {
  const t = computeTotals({ login_time: '09:00', logout_time: '18:30' }, S);
  assert.strictEqual(t.office_hours, 9.5);
  assert.strictEqual(t.wfh_hours, 0);
});

test('total hours combine office and WFH spans', () => {
  const t = computeTotals({ login_time: '09:00', logout_time: '18:40', wfh_start: '20:50', wfh_end: '22:10' }, S);
  assert.strictEqual(t.office_hours, 9.67);
  assert.strictEqual(t.wfh_hours, 1.33);
  assert.strictEqual(t.total_hours, 11);
});

test('extra hours = logout past office end plus WFH hours', () => {
  assert.strictEqual(extraHours({ logout_time: '18:40', wfh_hours: 1.33 }, S), 1.5);
  assert.strictEqual(extraHours({ logout_time: '18:30', wfh_hours: 0 }, S), 0);
  assert.strictEqual(extraHours({ logout_time: '20:00', wfh_hours: 0 }, S), 1.5);
});

test('no extra hours for logout before or at office end', () => {
  assert.strictEqual(extraHours({ logout_time: '18:00', wfh_hours: 0 }, S), 0);
});

test('late login uses the ten minute grace window', () => {
  assert.strictEqual(isLateLogin('09:10', S), false);
  assert.strictEqual(isLateLogin('09:11', S), true);
  assert.strictEqual(isLateLogin('09:00', S), false);
});

test('early logout is flagged strictly before office end', () => {
  assert.strictEqual(isEarlyLogout('18:29', S), true);
  assert.strictEqual(isEarlyLogout('18:30', S), false);
  assert.strictEqual(isEarlyLogout('19:00', S), false);
});

test('status precedence: Late > Extra Hours > WFH > Present', () => {
  assert.strictEqual(statusFor({ reported: true, late: true, extra_hours: 2, wfh: true }), 'Late');
  assert.strictEqual(statusFor({ reported: true, late: false, extra_hours: 1.5, wfh: true }), 'Extra Hours');
  assert.strictEqual(statusFor({ reported: true, late: false, extra_hours: 0, wfh: true }), 'WFH');
  assert.strictEqual(statusFor({ reported: true, late: false, extra_hours: 0, wfh: false }), 'Present');
});

test('no report means Absent regardless of other inputs', () => {
  assert.strictEqual(statusFor({ reported: false, late: false, extra_hours: 0, wfh: true }), 'Absent');
});

test('day classification: reported > holiday > absent', () => {
  assert.strictEqual(classifyDay('2026-12-17', { hasReport: true, isHoliday: true }), 'reported');
  assert.strictEqual(classifyDay('2026-12-17', { hasReport: false, isHoliday: true }), 'holiday');
  assert.strictEqual(classifyDay('2026-12-17', { hasReport: false, isHoliday: false }), 'absent');
});

test('warning ladder: 1st warning, 2nd final, 3rd+ escalated', () => {
  assert.strictEqual(warningLevelFor(1), 'warning');
  assert.strictEqual(warningLevelFor(2), 'final_warning');
  assert.strictEqual(warningLevelFor(3), 'escalated');
  assert.strictEqual(warningLevelFor(9), 'escalated');
  assert.strictEqual(warningLevelFor(0), null);
});

test('working days exclude holidays and the configured weekly offs', () => {
  const H = new Set(['2026-12-17']);
  // 2026-12-16 Wed, 2026-12-17 Thu (holiday), 2026-12-19 Sat, 2026-12-20 Sun.
  assert.strictEqual(isWorkingDay('2026-12-16', H, OFFS), true);
  assert.strictEqual(isWorkingDay('2026-12-17', H, OFFS), false); // holiday
  assert.strictEqual(isWorkingDay('2026-12-19', H, OFFS), false); // Saturday off
  assert.strictEqual(isWorkingDay('2026-12-20', H, OFFS), false); // Sunday off
});

test('custom weekly offs (e.g. only Sunday) keep Saturday working', () => {
  const H = new Set();
  const sundayOnly = new Set([0]);
  assert.strictEqual(isWorkingDay('2026-12-19', H, sundayOnly), true); // Saturday works
  assert.strictEqual(isWorkingDay('2026-12-20', H, sundayOnly), false); // Sunday off
});

test('display formatting matches the report layout', () => {
  assert.strictEqual(timeDisplay('09:00'), '09:00 AM');
  assert.strictEqual(timeDisplay('18:40'), '06:40 PM');
  assert.strictEqual(timeDisplay('20:50'), '8:50 PM');
  assert.strictEqual(timeDisplay('22:10'), '10:10 PM');
  assert.strictEqual(dateDisplay('2026-12-17'), '17/12/2026');
});

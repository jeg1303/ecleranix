const test = require('node:test');
const assert = require('node:assert');
const { buildContent, buildPdf, dayLines } = require('../src/services/exporters/pdf');
const { buildDocx } = require('../src/services/exporters/docx');
const { buildSlides, buildPptx } = require('../src/services/exporters/pptx');
const { buildCsv } = require('../src/services/exporters/sheets');

// Fixture shaped exactly like buildPeriodData() output.
const WORK_ITEMS_DAY1 = [
  { type: 'heading', text: 'ACE (AllCollegeEvent)' },
  { type: 'numbered', text: 'Tested conference bug fixes in the submit paper flow.' },
  { type: 'numbered', text: 'Reviewed hackathon portal flow and did smoke testing.' },
];
const WORK_ITEMS_DAY2 = [
  { type: 'numbered', text: 'Fixed paper submission validation errors in the review flow.' },
  { type: 'numbered', text: 'Deployed the patch build to staging and verified deployments.' },
  { type: 'bullet', text: 'Noted changes for fixing the Create Hackathon page.' },
];

function makeEmployee(name, overrides = {}) {
  const days = [
    {
      date: '2026-12-17',
      dateDisplay: '17/12/2026',
      status: 'Extra Hours',
      login: '09:00 AM',
      logout: '06:40 PM',
      wfh: '8:50 PM to 10:10 PM',
      wfhHours: 1.33,
      totalHours: 11,
      extraHours: 1.5,
      extraReason: 'Production hotfix verification',
      earlyLogout: false,
      workMode: 'WFH',
      items: WORK_ITEMS_DAY1,
    },
    {
      date: '2026-12-16',
      dateDisplay: '16/12/2026',
      status: 'WFH',
      login: '09:45 AM',
      logout: '06:30 PM',
      wfh: '',
      wfhHours: 0,
      totalHours: 9.58,
      extraHours: 0,
      extraReason: '',
      earlyLogout: false,
      workMode: 'WFH',
      items: WORK_ITEMS_DAY2,
    },
    ...(overrides.extraDays || []),
  ];
  return {
    id: 1,
    name,
    email: `${name.split(' ')[0].toLowerCase()}@company.com`,
    active: true,
    days,
    warnings: overrides.warnings || [{ date: '2026-12-16', level: 'warning', created_at: 'now' }],
    totals: {
      workingDays: days.length,
      present: 0,
      late: 0,
      absent: 0,
      wfh: 1,
      extraDays: 1,
      totalHours: 20.58,
      extraHours: 1.5,
      wfhHours: 1.33,
      warnings: overrides.warnings ? overrides.warnings.length : 1,
    },
  };
}

function makeData(single = true) {
  const employees = single ? [makeEmployee('Abinaya S')] : [makeEmployee('Abinaya S'), makeEmployee('Gopinath MJ')];
  return {
    start: '2026-12-16',
    end: '2026-12-17',
    employees,
    team: {
      employees: employees.length,
      workingDays: 2 * employees.length,
      present: 0,
      late: 0,
      absent: 0,
      wfh: employees.length,
      extraDays: employees.length,
      totalHours: 20.58 * employees.length,
      extraHours: 1.5 * employees.length,
      wfhHours: 1.33 * employees.length,
      warnings: employees.length,
    },
  };
}

const allItemTexts = () => [...WORK_ITEMS_DAY1, ...WORK_ITEMS_DAY2].map((i) => i.text);

test('PDF content lines contain every work item, headings, numbering, WFH line and extra reason', () => {
  const data = makeData();
  const content = buildContent(data);
  const flat = [...content.cover, ...content.days].join('\n');
  allItemTexts().forEach((text) => assert.ok(flat.includes(text), `missing work item: ${text}`));
  assert.ok(flat.includes('ACE (AllCollegeEvent)'));
  assert.ok(flat.includes('Name: Abinaya S'));
  assert.ok(flat.includes('Date: 17/12/2026'));
  assert.ok(flat.includes('Login Time: 09:00 AM'));
  assert.ok(flat.includes('Logout Time: 06:40 PM'));
  assert.ok(flat.includes('WFH: 8:50 PM to 10:10 PM'));
  assert.ok(flat.includes('1. Tested conference bug fixes'));
  assert.ok(flat.includes('2. Reviewed hackathon portal flow'));
  assert.ok(flat.includes('* Noted changes for fixing the Create Hackathon page.'));
  assert.ok(flat.includes('Extra hours reason: Production hotfix verification'));
  assert.ok(flat.includes('Work Report'));
  assert.ok(content.cover.some((l) => l.startsWith('Extra hours:')));
  assert.ok(content.cover.some((l) => l.startsWith('WFH days:')));
  assert.ok(content.cover.some((l) => l.startsWith('Warnings:')));
  assert.strictEqual(content.attendance.length, 2); // one attendance row per day
});

test('day lines render the report layout per day', () => {
  const emp = makeEmployee('Abinaya S');
  const lines = dayLines(emp, emp.days[0]);
  assert.strictEqual(lines[0], 'Name: Abinaya S');
  assert.ok(lines.includes('Date: 17/12/2026'));
  assert.ok(lines.includes('WFH: 8:50 PM to 10:10 PM'));
  assert.ok(lines.includes('Status: Extra Hours'));
});

test('PPT slide model includes every work item, day slides, summary and issues slide', () => {
  const data = makeData();
  const slides = buildSlides(data);
  const kinds = slides.map((s) => s.kind);
  assert.strictEqual(kinds[0], 'title');
  assert.strictEqual(kinds[1], 'summary');
  assert.ok(kinds.includes('issues'));
  const daySlides = slides.filter((s) => s.kind === 'day');
  assert.strictEqual(daySlides.length, 2);
  const slideText = slides.map((s) => [s.title, s.subtitle, ...(s.lines || []), ...(s.header || [])].join('\n')).join('\n');
  allItemTexts().forEach((text) => assert.ok(slideText.includes(text), `PPT missing item: ${text}`));
  assert.ok(slideText.includes('WFH: 8:50 PM to 10:10 PM'));
  assert.ok(slideText.includes('1.5'));
  assert.ok(slideText.includes('Production hotfix verification'));
  const issues = slides.find((s) => s.kind === 'issues');
  assert.ok(issues.lines.some((l) => l.startsWith('Warning')));
});

test('PPT continuation slides split overflowing work item lists, never cutting items', () => {
  const many = Array.from({ length: 21 }, (_, i) => ({ type: 'numbered', text: `Overflow item number ${i + 1}` }));
  const emp = makeEmployee('Abinaya S', {
    extraDays: [
      {
        date: '2026-12-15', dateDisplay: '15/12/2026', status: 'Present', login: '09:00 AM', logout: '06:30 PM',
        wfh: '', wfhHours: 0, totalHours: 9.5, extraHours: 0, extraReason: '', earlyLogout: false, items: many,
      },
    ],
  });
  const data = { start: '2026-12-15', end: '2026-12-17', employees: [emp], team: emp.totals };
  const slides = buildSlides(data);
  const slideText = slides.map((s) => [...(s.lines || [])].join('\n')).join('\n');
  many.forEach((it) => assert.ok(slideText.includes(it.text), `continuation slide lost: ${it.text}`));
  const daySlideCount = slides.filter((s) => s.kind === 'day' && s.title.includes('15/12/2026')).length;
  assert.ok(daySlideCount >= 3, 'overflowing day should span multiple slides');
  assert.ok(slides.some((s) => s.kind === 'day' && s.continuation === true));
});

test('team PPT export adds divider slides between employees', () => {
  const slides = buildSlides(makeData(false));
  const dividers = slides.filter((s) => s.kind === 'divider');
  assert.strictEqual(dividers.length, 2);
  assert.ok(dividers.some((d) => d.title === 'Abinaya S'));
  assert.ok(dividers.some((d) => d.title === 'Gopinath MJ'));
});

test('CSV export has one row per work item plus header, including the extra reason', () => {
  const csv = buildCsv(makeData());
  const lines = csv.split('\r\n');
  assert.strictEqual(lines.length, 1 + 6); // header + six work items
  allItemTexts().forEach((text) => assert.ok(csv.includes(text.replace(/"/g, '""')) || csv.includes(text)));
  assert.ok(csv.includes('Abinaya S'));
  assert.ok(csv.includes('17/12/2026'));
  assert.ok(csv.includes('Item type'));
  assert.ok(csv.includes('Extra reason'));
  assert.ok(csv.includes('Production hotfix verification'));
});

test('binary exporters produce documents for every format', async () => {
  const data = makeData();
  const pdf = await buildPdf(data);
  const docx = await buildDocx(data);
  const pptx = await buildPptx(data);
  assert.ok(Buffer.isBuffer(pdf) && pdf.length > 1000);
  assert.ok(Buffer.isBuffer(docx) && docx.length > 1000);
  assert.ok(Buffer.isBuffer(pptx) && pptx.length > 1000);
});

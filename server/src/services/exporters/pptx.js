/**
 * Slide model: title slide, summary slide with chart, then ONE SLIDE PER DAY
 * (continuation slides when work items overflow), divider slides between
 * employees for team exports, and a final issues slide. Pure builder
 * (unit-tested); buildPptx renders it.
 */
const MAX_ITEMS_PER_SLIDE = 8;

function daySlide(emp, day) {
  const header = [
    `${emp.name}`,
    `Date: ${day.dateDisplay}`,
    `Login Time: ${day.login || '-'}   Logout Time: ${day.logout || '-'}`,
    day.wfh ? `WFH: ${day.wfh}` : '',
    `Status: ${day.status}`,
    day.extraReason ? `Extra hours reason: ${day.extraReason}` : '',
  ].filter(Boolean);

  const numbered = (day.items || []).filter((i) => i.type === 'numbered');
  const bullets = (day.items || []).filter((i) => i.type === 'bullet');
  const headings = (day.items || []).filter((i) => i.type === 'heading');
  const body = [];
  headings.forEach((h) => body.push(h.text));
  numbered.forEach((n, i) => body.push(`${i + 1}. ${n.text}`));
  if (bullets.length) {
    body.push('WFH');
    bullets.forEach((b) => body.push(`* ${b.text}`));
  }
  return { header, body };
}

function buildSlides(data) {
  const slides = [];
  slides.push({ kind: 'title', title: 'Work Report', subtitle: `Period: ${data.start} to ${data.end}` });

  const t = data.team;
  slides.push({
    kind: 'summary',
    title: 'Summary',
    lines: [
      `Employees: ${data.employees.map((e) => e.name).join(', ')}`,
      `Working days: ${t.workingDays}`,
      `Total hours: ${t.totalHours}`,
      `Extra hours: ${t.extraHours}`,
      `WFH hours: ${t.wfhHours}`,
      `WFH days: ${t.wfh}`,
      `Present: ${t.present}`,
      `Late: ${t.late}`,
      `Absent: ${t.absent}`,
      `Warnings: ${t.warnings}`,
    ],
    chart: { present: t.present, late: t.late, absent: t.absent, wfh: t.wfh, extra: t.extraDays },
  });

  data.employees.forEach((emp) => {
    if (data.employees.length > 1) {
      slides.push({ kind: 'divider', title: emp.name, subtitle: emp.email });
    }
    for (const day of emp.days) {
      const { header, body } = daySlide(emp, day);
      for (let i = 0; i < body.length || i === 0; i += MAX_ITEMS_PER_SLIDE) {
        slides.push({
          kind: 'day',
          title: `${emp.name} - ${day.dateDisplay}`,
          header,
          lines: body.slice(i, i + MAX_ITEMS_PER_SLIDE),
          continuation: i > 0,
        });
        if (body.length === 0) break;
      }
    }
  });

  const issues = [];
  for (const emp of data.employees) {
    emp.days.filter((d) => d.status === 'Absent').forEach((d) => issues.push(`Absent: ${emp.name} on ${d.dateDisplay}`));
    emp.days.filter((d) => d.status === 'Late').forEach((d) => issues.push(`Late: ${emp.name} on ${d.dateDisplay}`));
    emp.warnings.forEach((w) => issues.push(`Warning (${w.level.replace('_', ' ')}): ${emp.name} for ${w.date}`));
  }
  slides.push({ kind: 'issues', title: 'Absences, Late Days & Warnings', lines: issues.length ? issues : ['No absences, late days or warnings in this period.'] });
  return slides;
}

async function buildPptx(data) {
  let PptxGenJS;
  try {
    PptxGenJS = require('pptxgenjs');
  } catch (e) {
    throw new Error('PPTX export is unavailable on this runtime (pptxgenjs failed to load). Use PDF, Word, Excel or CSV instead.');
  }
  try {
    const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  const slides = buildSlides(data);

  for (const s of slides) {
    const slide = pptx.addSlide();
    if (s.kind === 'title') {
      slide.addText(s.title, { x: 0.5, y: 0.8, fontSize: 30, bold: true });
      slide.addText(s.subtitle, { x: 0.5, y: 1.7, fontSize: 16, italic: true });
    } else if (s.kind === 'summary') {
      slide.addText(s.title, { x: 0.5, y: 0.4, fontSize: 22, bold: true });
      slide.addText(s.lines.join('\n'), { x: 0.5, y: 1.1, fontSize: 13 });
      slide.addChart('bar', [
        { name: 'Days', labels: ['Present', 'Late', 'Absent', 'WFH', 'Extra'], values: [s.chart.present, s.chart.late, s.chart.absent, s.chart.wfh, s.chart.extra] },
      ], { x: 4.8, y: 1.0, w: 4.5, h: 3.2 });
    } else if (s.kind === 'divider') {
      slide.addText(s.title, { x: 0.5, y: 1.6, fontSize: 34, bold: true });
      slide.addText(s.subtitle, { x: 0.5, y: 2.4, fontSize: 14 });
    } else if (s.kind === 'issues') {
      slide.addText(s.title, { x: 0.5, y: 0.4, fontSize: 22, bold: true });
      slide.addText(s.lines.join('\n'), { x: 0.5, y: 1.1, fontSize: 13 });
    } else {
      slide.addText(s.title + (s.continuation ? ' (cont.)' : ''), { x: 0.5, y: 0.35, fontSize: 18, bold: true });
      slide.addText(s.header.join('\n'), { x: 0.5, y: 0.95, fontSize: 12 });
      slide.addText(s.lines.join('\n'), { x: 0.5, y: 2.2, fontSize: 13 });
    }
  }
  return await pptx.write({ outputType: 'nodebuffer' });
  } catch (e) {
    throw new Error('PPTX export failed on this runtime; use PDF, Word, Excel or CSV instead.');
  }
}

module.exports = { buildPptx, buildSlides };

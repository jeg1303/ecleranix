const PDFDocument = require('pdfkit');

/**
 * Pure text model shared by PDF and Word rendering (and asserted by tests):
 * cover summary lines, then per-day blocks in the exact sample layout.
 */
function dayLines(emp, day) {
  const lines = [];
  lines.push(`Name: ${emp.name}`);
  lines.push(`Date: ${day.dateDisplay}`);
  lines.push(`Login Time: ${day.login || '-'}`);
  lines.push(`Logout Time: ${day.logout || '-'}`);
  if (day.wfh) lines.push(`WFH: ${day.wfh}`);
  if (day.extraReason) lines.push(`Extra hours reason: ${day.extraReason}`);
  lines.push(`Status: ${day.status}`);
  lines.push('Work Report');
  let n = 0;
  for (const item of day.items || []) {
    if (item.type === 'heading') lines.push(item.text);
    else if (item.type === 'numbered') lines.push(`${++n}. ${item.text}`);
    else lines.push(`* ${item.text}`);
  }
  lines.push('');
  return lines;
}

function buildContent(data) {
  const t = data.team;
  const cover = [
    `Employee${t.employees > 1 ? 's' : ''}: ${data.employees.map((e) => e.name).join(', ')}`,
    `Period: ${data.start} to ${data.end}`,
    `Working days: ${t.workingDays}`,
    `Total hours: ${t.totalHours}`,
    `Extra hours: ${t.extraHours}`,
    `WFH hours: ${t.wfhHours}`,
    `WFH days: ${t.wfh}`,
    `Present: ${t.present}`,
    `Late: ${t.late}`,
    `Absent: ${t.absent}`,
    `Warnings: ${t.warnings}`,
  ];
  const attendance = [];
  for (const emp of data.employees) {
    for (const day of emp.days) {
      attendance.push([emp.name, day.dateDisplay, day.status, day.login || '-', day.logout || '-', day.wfh || '-', day.totalHours ?? '-', day.extraHours ?? '-']);
    }
  }
  return { cover, days: data.employees.flatMap((emp) => emp.days.map((day) => dayLines(emp, day))), attendance };
}

function buildPdf(data) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const content = buildContent(data);
    doc.fontSize(16).fillColor('#111827').text('Work Report');
    doc.moveDown(0.2).fontSize(10).fillColor('#4b5563').text(content.cover.join('  |  '));
    doc.moveDown();
    content.cover.forEach((l) => doc.fontSize(10).fillColor('#111827').text(l));
    doc.moveDown();

    data.employees.forEach((emp) => {
      doc.addPage().fontSize(13).fillColor('#111827').text(emp.name);
      doc.fontSize(10).fillColor('#4b5563').text(`Working days ${emp.totals.workingDays} | Hours ${emp.totals.totalHours} | Extra ${emp.totals.extraHours}h | WFH ${emp.totals.wfhHours}h | Late ${emp.totals.late} | Absent ${emp.totals.absent} | Permission ${emp.totals.permission} | Warnings ${emp.totals.warnings}`);
      doc.moveDown();
      emp.days.forEach((day) => {
        const lines = dayLines(emp, day);
        lines.forEach((l) => {
          if (l === '') { doc.moveDown(0.5); return; }
          doc.fontSize(10).fillColor('#111827').text(l);
        });
      });
    });

    doc.addPage().fontSize(13).text('Attendance');
    doc.moveDown();
    content.attendance.forEach((row) => {
      doc.fontSize(9).fillColor('#111827').text(row.join('   |   '));
    });
    doc.end();
  });
}

module.exports = { buildPdf, buildContent, dayLines };

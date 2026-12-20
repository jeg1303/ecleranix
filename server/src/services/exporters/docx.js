const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, HeadingLevel } = require('docx');
const { buildContent, dayLines } = require('./pdf');

const cell = (text, bold) =>
  new TableCell({
    children: [new Paragraph({ children: [new TextRun({ text: String(text), bold: !!bold, size: 18 })] })],
    width: { size: 12, type: WidthType.PERCENTAGE },
  });

async function buildDocx(data) {
  const content = buildContent(data);
  const children = [
    new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: 'Work Report' })] }),
    ...content.cover.map((l) => new Paragraph({ children: [new TextRun({ text: l })] })),
  ];

  for (const emp of data.employees) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: emp.name })] }));
    const t = emp.totals;
    children.push(new Paragraph({ children: [new TextRun({ text: `Working days ${t.workingDays} | Hours ${t.totalHours} | Extra ${t.extraHours}h | WFH ${t.wfhHours}h | Late ${t.late} | Absent ${t.absent} | Permission ${t.permission} | Warnings ${t.warnings}`, italics: true })] }));
    for (const day of emp.days) {
      for (const line of dayLines(emp, day)) {
        children.push(new Paragraph({ children: [new TextRun({ text: line })] }));
      }
    }
  }

  children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: 'Attendance' })] }));
  const header = ['Employee', 'Date', 'Status', 'Login', 'Logout', 'WFH', 'Total', 'Extra'].map((h) => cell(h, true));
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [new TableRow({ children: header, tableHeader: true }), ...content.attendance.map((r) => new TableRow({ children: r.map((v) => cell(v)) }))],
    })
  );

  const doc = new Document({ sections: [{ children }] });
  return Packer.toBuffer(doc);
}

module.exports = { buildDocx };

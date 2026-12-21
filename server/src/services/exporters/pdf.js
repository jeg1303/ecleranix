/**
 * PDF exporter with two rendering paths:
 *
 * 1. pdfkit (preferred) — used wherever it initialises successfully (local
 *    Node, Vercel serverless).
 * 2. buildPdfLite — a dependency-free PDF writer used as a fallback for
 *    Cloudflare Workers, where pdfkit's filesystem-backed font loading is
 *    unavailable. Produces a multi-page, Helvetica, text layout from the
 *    exact same content model, so output parity is preserved.
 *
 * The content model (cover lines + per-day blocks + attendance table) is
 * shared with the Word exporter and asserted by tests.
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

let pdfkitDocFactory = null; // memoised: null until first probe, false when unavailable

function resolvePdfkit() {
  if (pdfkitDocFactory !== null) return pdfkitDocFactory;
  try {
    // Lazy require keeps module-initialisation failures recoverable (e.g.
    // pdfkit cannot read its font files on Cloudflare Workers).
    const PDFDocument = require('pdfkit');
    const probe = new PDFDocument({ margin: 40, size: 'A4' });
    probe.end(); // dispose the probe so no streams/listeners leak
    pdfkitDocFactory = PDFDocument;
  } catch {
    pdfkitDocFactory = false;
  }
  return pdfkitDocFactory;
}

function buildPdf(data) {
  return new Promise((resolve, reject) => {
    const PDFDocument = resolvePdfkit();
    if (!PDFDocument) {
      try { return resolve(buildPdfLite(data)); } catch (e2) { return reject(e2); }
    }
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', () => resolve(buildPdfLite(data)));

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
    } catch (e) {
      try { resolve(buildPdfLite(data)); } catch (e2) { reject(e2); }
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Dependency-free PDF fallback (used on Cloudflare Workers).
// Emits a valid single-font, multi-page PDF 1.4 document from plain text.
// ─────────────────────────────────────────────────────────────────────────────
const LITE_PAGE_W = 595, LITE_PAGE_H = 842;      // A4 in PDF points
const LITE_MARGIN = 48;
const LITE_LINE_H = 14;
const LITE_FONT_SIZE = 10;
const LITE_LINES_PER_PAGE = Math.floor((LITE_PAGE_H - 2 * LITE_MARGIN) / LITE_LINE_H);

function escPdfText(s) {
  return String(s)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    // Strip non Latin-1 characters (Helvetica WinAnsi encoding) so the
    // content stream stays byte-safe.
    .replace(/[^\x20-\x7E]/g, '');
}

function liteContentStream(lines) {
  let y = LITE_PAGE_H - LITE_MARGIN;
  const parts = ['BT', `/F1 ${LITE_FONT_SIZE} Tf`];
  for (const line of lines) {
    parts.push(`1 0 0 1 ${LITE_MARGIN} ${y} Tm (${escPdfText(line)}) Tj`);
    y -= LITE_LINE_H;
  }
  parts.push('ET');
  return parts.join('\n');
}

function buildPdfLite(data) {
  const content = buildContent(data);

  // Flatten the whole document into ordered text lines.
  const all = ['Work Report', '', ...content.cover, ''];
  for (const emp of data.employees) {
    all.push('', emp.name);
    const t = emp.totals;
    all.push(`Working days ${t.workingDays} | Hours ${t.totalHours} | Extra ${t.extraHours}h | WFH ${t.wfhHours}h | Late ${t.late} | Absent ${t.absent} | Warnings ${t.warnings}`);
    for (const day of emp.days) all.push(...dayLines(emp, day));
  }
  all.push('', 'Attendance', '');
  for (const row of content.attendance) all.push(row.join('   |   '));

  // Paginate.
  const pages = [];
  for (let i = 0; i < all.length; i += LITE_LINES_PER_PAGE) {
    pages.push(all.slice(i, i + LITE_LINES_PER_PAGE));
  }
  if (!pages.length) pages.push(['Work Report']);

  // Assemble PDF objects. Layout:
  //   1: Catalog   2: Pages   3: Font   then per page: <page> <contents>
  const objects = [];
  const pageObjIds = pages.map((_, i) => 4 + i * 2);

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  pages.forEach((lines, i) => {
    const pageId = pageObjIds[i];
    const contentsId = pageId + 1;
    const stream = liteContentStream(lines);
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LITE_PAGE_W} ${LITE_PAGE_H}] ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentsId} 0 R >>`;
    objects[contentsId] =
      `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`;
  });

  // Serialise with a correct xref table.
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(pdf, 'latin1');
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefStart = Buffer.byteLength(pdf, 'latin1');
  const count = objects.length; // ids 0..count-1 (0 unused)
  let xref = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let id = 1; id < count; id++) {
    xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `${xref}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

module.exports = { buildPdf, buildPdfLite, buildContent, dayLines };

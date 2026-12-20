function rowsFrom(data) {
  const rows = [['Employee', 'Date', 'Item type', 'Text', 'Login', 'Logout', 'WFH', 'Status', 'Total hours', 'Extra hours', 'Extra reason']];
  for (const emp of data.employees) {
    for (const day of emp.days) {
      for (const item of day.items || []) {
        rows.push([
          emp.name,
          day.dateDisplay,
          item.type,
          item.text,
          day.login || '',
          day.logout || '',
          day.wfh || '',
          day.status,
          day.totalHours ?? '',
          day.extraHours ?? '',
          day.extraReason || '',
        ]);
      }
    }
  }
  return rows;
}

function buildCsv(data) {
  return rowsFrom(data)
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
}

async function buildXlsx(data) {
  const XLSX = require('xlsx');
  const ws = XLSX.utils.aoa_to_sheet(rowsFrom(data));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Work Items');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = { buildCsv, buildXlsx, rowsFrom };

function csvField(value) {
  let text = value === null || value === undefined ? '' : String(value);

  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function toCsv(columns, rows) {
  const header = columns.map((column) => csvField(column.label)).join(',');
  const body = rows.map((row) => columns.map((column) => csvField(row[column.key])).join(','));

  return `\uFEFF${[header, ...body].join('\r\n')}\r\n`;
}

function attachmentName(filename) {
  const safe = String(filename || '').replace(/[^A-Za-z0-9._-]/g, '');
  return safe.toLowerCase().endsWith('.csv') ? safe : `${safe || 'attendance'}.csv`;
}

module.exports = {
  toCsv,
  attachmentName
};

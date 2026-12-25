// CSV for spreadsheet exports, following RFC 4180 and the one rule that
// matters for safety: a cell a spreadsheet would treat as a formula gets a
// leading apostrophe so it stays text. A student called "=HYPERLINK(...)" is
// a name, not something to run.

function escapeCell(value) {
  const raw = value === null || value === undefined ? "" : String(value);
  const guarded = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

// columns: [{ label, value(row) }]. Returns a CRLF-terminated CSV string.
function toCsv(columns, rows = []) {
  const header = columns.map((column) => escapeCell(column.label)).join(",");
  const lines = rows.map((row) => columns.map((column) => escapeCell(column.value(row))).join(","));
  return [header, ...lines].join("\r\n") + "\r\n";
}

module.exports = { toCsv, escapeCell };

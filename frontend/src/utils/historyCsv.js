/**
 * CSV export of the session history (T06). The columns are result summary fields only: id, time,
 * score, label, budget, threshold and top factors. No application value can reach the file
 * because the history items never contain one (NFR004, D1).
 */

/** Column order of the exported file. */
export const CSV_COLUMNS = ['id', 'scored_at', 'score', 'label', 'fpr_budget', 'threshold', 'top_factors'];

/**
 * Quote a cell when it holds a comma, quote or line break. A leading =, +, - or @ is prefixed
 * with an apostrophe so spreadsheet programs never run a cell as a formula.
 *
 * @param {string|number} value The cell value.
 * @returns {string} A safe CSV cell.
 */
export function csvCell(value) {
  let text = String(value ?? '');
  // Why: Number() also accepts "-Infinity" and "-1e5", so only a plain decimal skips the guard.
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Describe the factors of one item as "label (+); label (-)" text.
 *
 * @param {Array<{label:string, direction:string}>} factors Factors from the API.
 * @returns {string} Semicolon-separated list; "+" raises the score, "-" lowers it.
 */
export function factorsText(factors = []) {
  return factors.map((f) => `${f.label} (${f.direction === 'increases' ? '+' : '-'})`).join('; ');
}

/**
 * Build the CSV text. Rows are written from named summary fields, so a stray key on an item
 * is never exported.
 *
 * @param {Array<object>} items History items from GET /api/predictions.
 * @returns {string} CSV with a header row and CRLF line ends.
 */
export function buildHistoryCsv(items) {
  const rows = items.map((it) => [
    it.id, it.scored_at, Number(it.score).toFixed(3), it.label, it.fpr_budget,
    Number(it.threshold).toFixed(3), factorsText(it.factors),
  ]);
  return [CSV_COLUMNS, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/**
 * @param {Date} [now] Time to stamp the file with.
 * @returns {string} For example "screening-history-20261118-0930.csv".
 */
export function csvFileName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const day = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}`;
  return `screening-history-${day}-${p(now.getHours())}${p(now.getMinutes())}.csv`;
}

/**
 * Save text as a file through a temporary link. A BOM is added so Excel reads it as UTF-8.
 *
 * @param {string} text File content.
 * @param {string} fileName Download name.
 * @param {string} [type] MIME type.
 */
export function downloadText(text, fileName, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

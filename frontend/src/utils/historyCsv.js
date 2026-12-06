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
 */
export function csvCell(value) {
  let text = String(value ?? '');
  // Why: Number() also accepts "-Infinity" and "-1e5", so only a plain decimal skips the guard.
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Factors as "label (+); label (-)" text; "+" raises the score, "-" lowers it. */
export function factorsText(factors = []) {
  return factors.map((f) => `${f.label} (${f.direction === 'increases' ? '+' : '-'})`).join('; ');
}

/** CSV text (header row, CRLF) from history items. Rows use named summary fields, so a stray key is never exported. */
export function buildHistoryCsv(items) {
  const rows = items.map((it) => [
    it.id, it.scored_at, Number(it.score).toFixed(3), it.label, it.fpr_budget,
    Number(it.threshold).toFixed(3), factorsText(it.factors),
  ]);
  return [CSV_COLUMNS, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** File name such as "screening-history-20261118-0930.csv". */
export function csvFileName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const day = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}`;
  return `screening-history-${day}-${p(now.getHours())}${p(now.getMinutes())}.csv`;
}

/** Save text as a file through a temporary link; a BOM makes Excel read it as UTF-8. */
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

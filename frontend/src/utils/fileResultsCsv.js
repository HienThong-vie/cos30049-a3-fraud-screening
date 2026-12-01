/**
 * CSV export of a file analysis (T18, NFR004). The columns are the row's place in the file, the
 * model score, the label and the top factors. The analysis response holds no application
 * values, so none can reach the file. Cells reuse the history export's formula-safe quoting.
 */
import { csvCell, factorsText } from './historyCsv.js';

/** Column order of the exported file. */
export const FILE_CSV_COLUMNS = ['row', 'where', 'score', 'label', 'top_factors'];

/**
 * @param {Array<{row: number, where: string, score: number, label: string,
 *   factors?: Array<{label: string, direction: string}>}>} rows Rows from the analysis.
 * @returns {string} CSV with a header row and CRLF line ends.
 */
export function buildFileResultsCsv(rows) {
  const body = rows.map((r) => [r.row, r.where, Number(r.score).toFixed(3), r.label, factorsText(r.factors)]);
  return [FILE_CSV_COLUMNS, ...body].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/**
 * @param {Date} [now] Time to stamp the file with.
 * @returns {string} For example "file-analysis-20261201-1504.csv".
 */
export function fileResultsCsvName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `file-analysis-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.csv`;
}

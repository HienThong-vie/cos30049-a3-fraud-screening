/**
 * Template CSV for the Import tab (T19): the 26 field names as the header and one synthetic
 * example row (reference case V01), built in the browser so no request is needed.
 */
import sampleApps from '../data/sampleApplications.json';
import { csvCell } from './historyCsv.js';

/** Template CSV: the 26 field names as the header and one synthetic example row. */
export function buildTemplateCsv(fields) {
  const example = sampleApps[0].application;
  const row = fields.map((f) => csvCell(example[f.name] ?? ''));
  return `${fields.map((f) => csvCell(f.name)).join(',')}\r\n${row.join(',')}\r\n`;
}

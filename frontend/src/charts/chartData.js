/**
 * Pure helpers that turn API responses into chart inputs, labels and text summaries.
 * Nothing here is hard-coded data: every figure is read from the response (hard rule 5).
 * Kept free of React and Plotly so the maths and wording can be unit tested.
 */

/** Defaults the category chart starts from and Reset returns to (chart plan section 2). */
export const DEFAULT_FEATURE = 'payment_type';
export const DEFAULT_MONTHS = [0, 5];

/**
 * @param {number} value A percentage such as 1.0253.
 * @returns {string} "1.03%".
 */
export function fmtPct(value) {
  return `${value.toFixed(2)}%`;
}

/**
 * @param {number} value A count.
 * @returns {string} The count with thousands separators.
 */
export function fmtCount(value) {
  return value.toLocaleString('en-US');
}

/**
 * Display text for one level. Binary flags arrive as 0 / 1 and are shown as No / Yes.
 *
 * @param {string|number} level Level value from the API.
 * @param {string} kind Feature kind ('category', 'binary' or 'ordinal').
 * @returns {string} Label for axes, tooltips and tables.
 */
export function levelLabel(level, kind) {
  if (kind === 'binary') return Number(level) === 1 ? 'Yes' : 'No';
  return String(level);
}

/**
 * Sort levels by fraud rate, highest first, without changing the input.
 *
 * @param {Array<{rate:number}>} levels Rows from the category response.
 * @returns {Array} A sorted copy.
 */
export function sortByRate(levels) {
  return [...levels].sort((a, b) => b.rate - a.rate);
}

/**
 * Text summary of the monthly chart for screen readers and the caption area.
 *
 * @param {Array<{month:number,n:number,rate:number}>} rows Monthly rows.
 * @param {number[]} testMonths [first, last] test month from the response.
 * @returns {string} One or two sentences built from the data.
 */
export function summariseMonthly(rows, testMonths) {
  if (!rows.length) return 'No monthly data.';
  const first = rows[0];
  const last = rows[rows.length - 1];
  const top = rows.reduce((a, b) => (b.rate > a.rate ? b : a));
  const dir = last.rate > first.rate ? 'rose' : last.rate < first.rate ? 'fell' : 'stayed level';
  return `Fraud rate ${dir} from ${fmtPct(first.rate)} in month ${first.month} to ${fmtPct(last.rate)} in month ${last.month}. `
    + `Highest month: ${top.month} at ${fmtPct(top.rate)} (${fmtCount(top.n)} applications). `
    + `Months ${testMonths[0]} to ${testMonths[1]} are test months.`;
}

/**
 * Text summary of the category chart.
 *
 * @param {{levels:Array,overall:{n:number,rate:number},months:number[]}} data Category response.
 * @param {string} featureLabel Display name of the feature.
 * @param {string} kind Feature kind.
 * @returns {string} Highest and lowest group plus the overall rate.
 */
export function summariseCategory(data, featureLabel, kind) {
  const sorted = sortByRate(data.levels);
  if (!sorted.length) return 'No groups to show.';
  const hi = sorted[0];
  const lo = sorted[sorted.length - 1];
  return `${featureLabel}, months ${data.months[0]} to ${data.months[1]}: overall rate ${fmtPct(data.overall.rate)}. `
    + `Highest: ${levelLabel(hi.level, kind)} at ${fmtPct(hi.rate)} (${fmtCount(hi.n)} applications). `
    + `Lowest: ${levelLabel(lo.level, kind)} at ${fmtPct(lo.rate)}.`;
}

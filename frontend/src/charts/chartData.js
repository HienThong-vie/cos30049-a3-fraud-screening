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

/**
 * Total cases per class, summed from the bin counts (the response gives counts per bin only).
 *
 * @param {{classes:{fraud:number[],legit:number[]}}} dist Score-distribution response.
 * @returns {{fraud:number, legit:number}} Totals.
 */
export function classTotals(dist) {
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  return { fraud: sum(dist.classes.fraud), legit: sum(dist.classes.legit) };
}

/**
 * Turn the pre-binned score counts into per-class shares (each class sums to 1), so the two
 * classes can be compared on one axis although legitimate cases outnumber fraud about 70 to 1.
 * Empty bins become null so the log axis draws a gap instead of a zero.
 *
 * @param {{bin_edges:number[], classes:{fraud:number[],legit:number[]}}} dist
 *   Score-distribution response.
 * @returns {{centres:number[], widths:number, fraud:Array<number|null>, legit:Array<number|null>}} Bin data.
 */
export function binShares(dist) {
  const { bin_edges: edges, classes } = dist;
  const totals = classTotals(dist);
  const centres = classes.fraud.map((_, i) => (edges[i] + edges[i + 1]) / 2);
  const share = (counts, total) => counts.map((c) => (c > 0 && total > 0 ? c / total : null));
  return {
    centres,
    width: edges[1] - edges[0],
    fraud: share(classes.fraud, totals.fraud),
    legit: share(classes.legit, totals.legit),
  };
}

/**
 * Pick log-axis bounds and tick marks that cover every non-empty bin share.
 *
 * @param {Array<number|null>} values All shares of both classes.
 * @returns {{range:number[], tickvals:number[], ticktext:string[]}} Axis range in log10 units plus ticks.
 */
export function logShareAxis(values) {
  const positive = values.filter((v) => v !== null && v > 0);
  const lo = Math.floor(Math.log10(Math.min(...positive)));
  const hi = Math.log10(Math.max(...positive)) + 0.1;
  const tickvals = [];
  // Skip the very bottom tick so its label never collides with the x-axis labels.
  for (let p = lo + 1; p <= 0; p += 1) tickvals.push(10 ** p);
  return { range: [lo, hi], tickvals, ticktext: tickvals.map((v) => `${+(v * 100).toPrecision(2)}%`) };
}

/**
 * Format a budget key from the API ("0.05") as a label ("5%").
 *
 * @param {string|number} budget Budget key or number.
 * @returns {string} Percent label.
 */
export function budgetLabel(budget) {
  return `${+(Number(budget) * 100).toFixed(2)}%`;
}

/**
 * Place live prediction markers. Markers sit on a hidden 0 to 1 axis; cases that land in the
 * same score bin are stacked so none hides another.
 *
 * @param {Array<{score:number}>} items History items, newest first.
 * @param {number} binWidth Width of one score bin.
 * @returns {number[]} One y value per item.
 */
export function markerHeights(items, binWidth) {
  const seen = new Map();
  return items.map((it) => {
    const bin = Math.min(Math.floor(it.score / binWidth), Math.round(1 / binWidth) - 1);
    const k = seen.get(bin) ?? 0;
    seen.set(bin, k + 1);
    return 0.07 + 0.08 * (k % 10);
  });
}

/**
 * Text summary of the score chart: the latest live case against its threshold, then the test
 * sample counts at each budget. Every number is read from the responses.
 *
 * @param {object} dist Score-distribution response.
 * @param {Array<{score:number,threshold:number,fpr_budget:number,label:string}>} items History, newest first.
 * @returns {string} Two or three sentences.
 */
export function summariseScores(dist, items) {
  const totals = classTotals(dist);
  const parts = [];
  if (items.length) {
    const c = items[0];
    parts.push(`Your latest model score ${c.score.toFixed(3)} is ${c.score >= c.threshold ? 'at or above' : 'below'} the ${budgetLabel(c.fpr_budget)} review threshold (${c.threshold.toFixed(3)}): ${c.label}.`);
  } else {
    parts.push('No cases scored yet in this session.');
  }
  Object.entries(dist.thresholds).forEach(([budget, t]) => {
    parts.push(`At the ${budgetLabel(budget)} budget (threshold ${t.value.toFixed(3)}) the test sample flags ${fmtCount(t.tp)} of ${fmtCount(totals.fraud)} fraud cases and ${fmtCount(t.fp)} of ${fmtCount(totals.legit)} legitimate cases.`);
  });
  return parts.join(' ');
}

/**
 * Prepare factor rows for the "why this score" chart: sort by absolute contribution, largest first.
 *
 * @param {Array<{field:string,label:string,direction:string,contribution:number}>} factors Factors from the predict response.
 * @returns {Array} A sorted copy.
 */
export function sortFactors(factors) {
  return [...factors].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
}

/**
 * Text summary of the factor chart, naming the direction in words so colour is never the only cue.
 *
 * @param {Array<{label:string,direction:string,contribution:number}>} factors Sorted factors.
 * @returns {string} "Raises the score: A (+0.52), B (+0.20). Lowers the score: C (-0.31)."
 */
export function summariseFactors(factors) {
  const signed = (f) => `${f.label} (${f.contribution > 0 ? '+' : ''}${f.contribution.toFixed(2)})`;
  const up = factors.filter((f) => f.direction === 'increases').map(signed);
  const down = factors.filter((f) => f.direction !== 'increases').map(signed);
  const out = [];
  if (up.length) out.push(`Raises the score: ${up.join(', ')}.`);
  if (down.length) out.push(`Lowers the score: ${down.join(', ')}.`);
  return out.join(' ');
}

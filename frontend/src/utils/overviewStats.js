/**
 * Pure helpers that turn the monthly stats response into the overview totals (FR006).
 * Every number is summed from the API rows; nothing is typed in.
 */

/**
 * Sum applications and confirmed frauds over a month range.
 *
 * @param {Array<{month: number, n: number, frauds: number}>} rows Monthly rows from the API.
 * @param {[number, number]} range Inclusive first and last month.
 * @returns {{n: number, frauds: number, ratePct: number}} Totals and the fraud rate in percent.
 */
export function sumRange(rows, [first, last]) {
  const picked = rows.filter((r) => r.month >= first && r.month <= last);
  const n = picked.reduce((a, r) => a + r.n, 0);
  const frauds = picked.reduce((a, r) => a + r.frauds, 0);
  return { n, frauds, ratePct: n ? (frauds / n) * 100 : 0 };
}

/**
 * Build development, test and overall totals from GET /api/stats/monthly.
 *
 * @param {{rows: Array, dev_months: [number, number], test_months: [number, number]}} monthly API body.
 * @returns {{dev: object, test: object, all: object, devRange: [number, number], testRange: [number, number]}}
 *   Totals per period plus the month ranges, for display.
 */
export function summariseMonthlyTotals(monthly) {
  const dev = sumRange(monthly.rows, monthly.dev_months);
  const test = sumRange(monthly.rows, monthly.test_months);
  const n = dev.n + test.n;
  const frauds = dev.frauds + test.frauds;
  return {
    dev,
    test,
    all: { n, frauds, ratePct: n ? (frauds / n) * 100 : 0 },
    devRange: monthly.dev_months,
    testRange: monthly.test_months,
  };
}

/** @param {number} n Whole number. @returns {string} Number with thousands separators. */
export const fmtInt = (n) => n.toLocaleString('en-US');

/** @param {number} p Percent value. @param {number} [d] Decimals. @returns {string} e.g. "1.02%". */
export const fmtPercent = (p, d = 2) => `${p.toFixed(d)}%`;

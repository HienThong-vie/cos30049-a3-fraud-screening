/**
 * Pure helpers that turn the monthly stats response into the overview totals (FR006).
 * Every number is summed from the API rows; nothing is typed in.
 */

/** Sum applications and frauds over an inclusive month range; returns {n, frauds, ratePct}. */
export function sumRange(rows, [first, last]) {
  const picked = rows.filter((r) => r.month >= first && r.month <= last);
  const n = picked.reduce((a, r) => a + r.n, 0);
  const frauds = picked.reduce((a, r) => a + r.frauds, 0);
  return { n, frauds, ratePct: n ? (frauds / n) * 100 : 0 };
}

/** Development, test and overall totals (plus the month ranges) from GET /api/stats/monthly. */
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

/** Whole number with thousands separators. */
export const fmtInt = (n) => n.toLocaleString('en-US');

/** Percent value with `d` decimals, e.g. "1.02%". */
export const fmtPercent = (p, d = 2) => `${p.toFixed(d)}%`;

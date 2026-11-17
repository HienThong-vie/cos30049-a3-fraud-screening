/**
 * Unit tests for the overview totals helpers (FR006): sums come from the rows, nothing is typed in.
 */
import { describe, expect, it } from 'vitest';

import { fmtInt, fmtPercent, summariseMonthlyTotals, sumRange } from './overviewStats.js';

const rows = [
  { month: 0, n: 10, frauds: 1 },
  { month: 1, n: 30, frauds: 1 },
  { month: 2, n: 60, frauds: 6 },
];

describe('overview totals', () => {
  it('sums an inclusive month range and gives the rate in percent', () => {
    expect(sumRange(rows, [0, 1])).toEqual({ n: 40, frauds: 2, ratePct: 5 });
  });

  it('returns a zero rate for an empty range instead of NaN', () => {
    expect(sumRange(rows, [5, 6])).toEqual({ n: 0, frauds: 0, ratePct: 0 });
  });

  it('combines development and test periods', () => {
    const t = summariseMonthlyTotals({ rows, dev_months: [0, 1], test_months: [2, 2] });
    expect(t.all).toEqual({ n: 100, frauds: 8, ratePct: 8 });
    expect(t.test.frauds).toBe(6);
  });

  it('formats numbers', () => {
    expect(fmtInt(794989)).toBe('794,989');
    expect(fmtPercent(1.0234)).toBe('1.02%');
  });
});

/**
 * Tests for the history CSV builder (T06, NFR004): columns, factor text, quoting, formula
 * safety, file name, and that no application value can appear in the file.
 */
import { describe, expect, it } from 'vitest';

import { CSV_COLUMNS, buildHistoryCsv, csvCell, csvFileName, factorsText } from './historyCsv.js';

const item = {
  id: 'p_3f9a1c2d',
  scored_at: '2026-11-18T09:30:00Z',
  score: 0.41234,
  threshold: 0.300830880968,
  fpr_budget: 0.05,
  label: 'Needs review',
  factors: [
    { field: 'velocity_6h', label: 'Applications in last 6 hours', direction: 'increases', contribution: 0.6 },
    { field: 'bank_months_count', label: 'Months with previous bank', direction: 'decreases', contribution: -0.1 },
  ],
  // A stray key must never reach the file.
  velocity_6h: 4321,
};

describe('history CSV', () => {
  it('writes the agreed columns and one row per item', () => {
    const lines = buildHistoryCsv([item, { ...item, id: 'p_2' }]).trim().split('\r\n');
    expect(lines[0]).toBe(CSV_COLUMNS.join(','));
    expect(lines[0]).toBe('id,scored_at,score,label,fpr_budget,threshold,top_factors');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(
      'p_3f9a1c2d,2026-11-18T09:30:00Z,0.412,Needs review,0.05,0.301,Applications in last 6 hours (+); Months with previous bank (-)',
    );
  });

  it('never exports values that are not summary fields', () => {
    expect(buildHistoryCsv([item])).not.toContain('4321');
  });

  it('writes only a header for an empty history', () => {
    expect(buildHistoryCsv([])).toBe(`${CSV_COLUMNS.join(',')}\r\n`);
  });

  it('formats factors with + for raises and - for lowers', () => {
    expect(factorsText(item.factors)).toBe('Applications in last 6 hours (+); Months with previous bank (-)');
    expect(factorsText(undefined)).toBe('');
  });

  it('quotes cells and blocks formula injection', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell(-0.5)).toBe('-0.5');
  });

  it('neutralises formula-like text that Number() would accept', () => {
    for (const bad of ['-Infinity', '+1', '-1e5', '-0x10', '-', '@cmd', '\tx', '\rx']) {
      expect(csvCell(bad).replace(/^"/, '')[0]).toBe("'");
    }
    expect(csvCell('-12')).toBe('-12');
    expect(csvCell('3.25')).toBe('3.25');
  });

  it('names the file with the date and time', () => {
    expect(csvFileName(new Date(2026, 10, 18, 9, 5))).toBe('screening-history-20261118-0905.csv');
  });
});

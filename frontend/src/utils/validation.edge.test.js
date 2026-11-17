/**
 * Boundary and wording checks for the validation rules (FR002): inclusive limits, odd number
 * text, whole-form validation and the summary sentence.
 */
import { describe, expect, it } from 'vitest';

import { summaryText, validateAll, validateField } from './validation.js';

const num = { name: 'a', label: 'Score A', kind: 'number', min: 0, max: 1, nullable: false };
const int = { name: 'b', label: 'Months B', kind: 'int', min: 0, max: 428, nullable: true };
const cat = { name: 'c', label: 'Plan C', kind: 'category', options: [{ value: 'AA' }] };

describe('validateField boundaries', () => {
  it('accepts both limits and rejects values just outside them', () => {
    expect(validateField(num, '0', false)).toBeNull();
    expect(validateField(num, '1', false)).toBeNull();
    expect(validateField(num, '1.0000001', false)).toMatch(/^Must be from 0 to 1/);
    expect(validateField(num, '-0.0000001', false)).toMatch(/^Must be from 0 to 1/);
  });

  it('accepts exponent and leading-dot numbers and rejects NaN, Infinity and mixed text', () => {
    expect(validateField(num, '.5', false)).toBeNull();
    expect(validateField(num, '5e-1', false)).toBeNull();
    for (const bad of ['NaN', 'Infinity', '1,5', '0.5abc', '--1', '0x1']) {
      expect(validateField(num, bad, false)).toMatch(/Must be a number/);
    }
  });

  it('trims spaces and treats a blank as missing', () => {
    expect(validateField(num, '  0.5 ', false)).toBeNull();
    expect(validateField(num, '   ', false)).toMatch(/^Required/);
    expect(validateField(cat, '', false)).toMatch(/Choose one/);
  });

  it('says whole number for an empty int field', () => {
    expect(validateField({ ...int, nullable: false }, '', false)).toMatch(/whole number from 0 to 428/);
  });
});

describe('validateAll and summaryText', () => {
  it('returns only the failing fields, honouring Not recorded', () => {
    const errors = validateAll([num, int, cat], { a: '2', b: '', c: 'AA' }, { b: true });
    expect(Object.keys(errors)).toEqual(['a']);
    expect(validateAll([num], { a: '0.5' }, {})).toEqual({});
  });

  it('rewrites inline messages as full sentences naming the field', () => {
    expect(summaryText('Score A', validateField(num, '', false))).toMatch(/^Score A is required\./);
    expect(summaryText('Plan C', validateField(cat, 'zz', false))).toBe('Choose one of the listed options for Plan C.');
    expect(summaryText('Score A', validateField(num, '3', false))).toMatch(/^Score A must be from 0 to 1/);
  });
});

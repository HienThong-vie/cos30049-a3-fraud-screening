/**
 * Unit tests for the shared validation rules (FR002): strict kinds, ranges, options, null.
 */
import { describe, expect, it } from 'vitest';

import { validateField } from './validation.js';

const num = { name: 'a', label: 'A', kind: 'number', min: 0, max: 1, nullable: false };
const int = { name: 'b', label: 'B', kind: 'int', min: 0, max: 10, nullable: true };
const cat = { name: 'c', label: 'C', kind: 'category', options: [{ value: 'AA' }, { value: 'AB' }] };
const bin = { name: 'd', label: 'D', kind: 'binary', options: [{ value: 1 }, { value: 0 }] };

describe('validateField', () => {
  it('accepts decimals off the step grid and rejects text, empty and out of range', () => {
    expect(validateField(num, '0.333', false)).toBeNull();
    expect(validateField(num, 'abc', false)).toMatch(/Must be a number/);
    expect(validateField(num, '', false)).toMatch(/^Required/);
    expect(validateField(num, '1.4', false)).toBe('Must be from 0 to 1. You entered 1.4.');
    expect(validateField(num, 'true', false)).toMatch(/Must be a number/);
  });

  it('accepts whole floats for int but not fractions', () => {
    expect(validateField(int, '5.0', false)).toBeNull();
    expect(validateField(int, '5.5', false)).toMatch(/whole number/);
  });

  it('skips checks when a nullable field is Not recorded, but not for required fields', () => {
    expect(validateField(int, '', true)).toBeNull();
    expect(validateField(num, '', true)).toMatch(/^Required/);
  });

  it('is case-sensitive for categories and strict for binary', () => {
    expect(validateField(cat, 'AA', false)).toBeNull();
    expect(validateField(cat, 'aa', false)).toMatch(/Choose one/);
    expect(validateField(bin, '1', false)).toBeNull();
    expect(validateField(bin, 'true', false)).toMatch(/Choose one/);
  });
});

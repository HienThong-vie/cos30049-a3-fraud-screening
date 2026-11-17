/**
 * Extra cases for the API error normaliser (FR010, NFR007): 404, odd 422 bodies, cancelled
 * requests, and a check that raw response text never reaches the message shown to people.
 */
import { describe, expect, it } from 'vitest';

import { normalizeError } from './errors.js';

/** Build an Axios-like error with a response. */
const withResponse = (status, data) => ({ response: { status, data } });

describe('normalizeError edge cases', () => {
  it('maps a 404 to an unknown error with the status kept and no issues', () => {
    const e = normalizeError(withResponse(404, { detail: 'Not found', code: 'NOT_FOUND' }));
    expect(e).toMatchObject({ kind: 'unknown', status: 404, issues: [] });
    expect(e.message).not.toMatch(/Not found/);
  });

  it('does not treat a 422 without a detail list as field issues', () => {
    const e = normalizeError(withResponse(422, { detail: 'oops' }));
    expect(e.kind).toBe('unknown');
    expect(e.issues).toEqual([]);
  });

  it('uses a generic text when a 422 item has no message and drops wrapper-only locations', () => {
    const e = normalizeError(withResponse(422, { detail: [{ loc: ['body', 'application'], type: 'missing' }] }));
    expect(e.issues).toEqual([{ field: null, message: 'Invalid value.' }]);
  });

  it('keeps every 422 item and picks the last loc segment as the field', () => {
    const e = normalizeError(withResponse(422, {
      detail: [
        { loc: ['body', 'application', 'velocity_6h'], msg: 'Input should be less than or equal to 16000', type: 'less_than_equal' },
        { loc: ['body', 'fpr_budget'], msg: 'Input should be 0.05 or 0.01', type: 'literal_error' },
      ],
    }));
    expect(e.issues.map((i) => i.field)).toEqual(['velocity_6h', 'fpr_budget']);
  });

  it('reports a cancelled request as a quiet unknown error', () => {
    expect(normalizeError({ code: 'ERR_CANCELED' }).kind).toBe('unknown');
  });

  it('treats null, undefined and strings as a network failure without throwing', () => {
    for (const v of [null, undefined, 'boom']) expect(normalizeError(v).kind).toBe('network');
  });

  it('never copies a stack trace or file path from a 500 body into the message', () => {
    const e = normalizeError(withResponse(500, { detail: 'Traceback (most recent call last): File "/srv/app/x.py"', code: 'INTERNAL' }));
    expect(e.kind).toBe('server');
    expect(e.message).not.toMatch(/Traceback|\.py|srv/);
  });
});

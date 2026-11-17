/**
 * Tests for the API error normaliser (FR010, NFR007).
 */
import { describe, expect, it } from 'vitest';

import { normalizeError } from './errors.js';

describe('normalizeError', () => {
  it('maps a 422 to field issues using the last loc segment', () => {
    const e = normalizeError({
      response: {
        status: 422,
        data: {
          detail: [
            { loc: ['body', 'application', 'velocity_6h'], msg: 'bad', type: 'x' },
            { loc: ['body', 'fpr_budget'], msg: 'budget', type: 'y' },
          ],
        },
      },
    });
    expect(e.kind).toBe('validation');
    expect(e.issues).toEqual([
      { field: 'velocity_6h', message: 'bad' },
      { field: 'fpr_budget', message: 'budget' },
    ]);
  });

  it('maps 503, 500, timeout and network failures', () => {
    expect(normalizeError({ response: { status: 503, data: { detail: 'down', code: 'MODEL_UNAVAILABLE' } } }).kind).toBe('model_unavailable');
    expect(normalizeError({ response: { status: 500, data: { detail: 'oops', code: 'INTERNAL' } } }).kind).toBe('server');
    expect(normalizeError({ code: 'ECONNABORTED' }).kind).toBe('timeout');
    expect(normalizeError({ code: 'ERR_NETWORK' }).kind).toBe('network');
  });
});

describe('normalizeError details', () => {
  it('keeps the MODEL_UNAVAILABLE code and never copies the response body into the message', () => {
    const e = normalizeError({ response: { status: 503, data: { detail: 'Traceback at /srv/app.py', code: 'MODEL_UNAVAILABLE' } } });
    expect(e.code).toBe('MODEL_UNAVAILABLE');
    expect(e.message).not.toMatch(/Traceback|srv/);
  });

  it('treats an Axios timeout message as a timeout', () => {
    expect(normalizeError({ message: 'timeout of 10000ms exceeded' }).kind).toBe('timeout');
  });

  // P03-D1: a proxy answers 5xx with no JSON when the API is down; that means "unreachable".
  it.each([['empty string', ''], ['null', null], ['plain text', 'Internal Server Error'], ['empty object', {}]])(
    'treats a 5xx with %s body as the service being unreachable',
    (_name, data) => {
      expect(normalizeError({ response: { status: 500, data } }).kind).toBe('network');
      expect(normalizeError({ response: { status: 502, data } }).kind).toBe('network');
      expect(normalizeError({ response: { status: 503, data } }).kind).toBe('network');
    },
  );
});

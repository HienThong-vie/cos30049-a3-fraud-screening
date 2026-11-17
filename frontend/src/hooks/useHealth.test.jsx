/**
 * useHealth tests (FR010, D4): service states, the FraudLM status read from GET /api/health
 * (with the older fraudlm_enabled flag as a fallback), and faster polling while the model loads.
 */
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getHealth } from '../api/client.js';
import useHealth, { fraudlmStatusOf } from './useHealth.js';

vi.mock('../api/client.js', () => ({ getHealth: vi.fn() }));

/** Prints the hook's state so the test can read it. */
function Probe() {
  const h = useHealth();
  return <p>{h.state}/{h.fraudlm}</p>;
}

// Braces matter: a function returned from beforeEach is run as a teardown by Vitest.
beforeEach(() => { vi.mocked(getHealth).mockReset(); });
afterEach(() => { vi.useRealTimers(); });

describe('fraudlmStatusOf', () => {
  it('reads fraudlm_status and falls back to fraudlm_enabled', () => {
    expect(fraudlmStatusOf({ fraudlm_status: 'loading' })).toBe('loading');
    expect(fraudlmStatusOf({ fraudlm_status: 'failed', fraudlm_enabled: true })).toBe('failed');
    expect(fraudlmStatusOf({ fraudlm_enabled: true })).toBe('ready');
    expect(fraudlmStatusOf({ fraudlm_enabled: false })).toBe('off');
    expect(fraudlmStatusOf({ fraudlm_status: 'weird' })).toBe('off');
    expect(fraudlmStatusOf(null)).toBe('off');
  });
});

describe('useHealth', () => {
  it('reports ready service and model state', async () => {
    vi.mocked(getHealth).mockResolvedValue({ status: 'ok', model_loaded: true, fraudlm_status: 'ready' });
    render(<Probe />);
    expect(await screen.findByText('ready/ready')).toBeInTheDocument();
  });

  it('polls every 5 s while FraudLM loads, then switches to ready', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(getHealth)
      .mockResolvedValueOnce({ status: 'ok', model_loaded: true, fraudlm_status: 'loading' })
      .mockResolvedValue({ status: 'ok', model_loaded: true, fraudlm_status: 'ready' });
    render(<Probe />);
    expect(await screen.findByText('ready/loading')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(5100));
    expect(await screen.findByText('ready/ready')).toBeInTheDocument();
    expect(getHealth).toHaveBeenCalledTimes(2);
  });

  it('marks the service unreachable when the check fails', async () => {
    vi.mocked(getHealth).mockImplementation(() => Promise.reject(new Error('Network Error')));
    render(<Probe />);
    expect(await screen.findByText('unreachable/off')).toBeInTheDocument();
  });
});

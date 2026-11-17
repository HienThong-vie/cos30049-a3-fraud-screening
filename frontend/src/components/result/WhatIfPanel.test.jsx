/**
 * Tests for the what-if panel (T12) with a mocked predict API: debounced re-score with
 * record:false, cancel of a stale request, validation without a request, delta text, error
 * with Retry, and Reset.
 */
import { ThemeProvider } from '@mui/material';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { predict } from '../../api/predict.js';
import samples from '../../data/sampleApplications.json';
import schema from '../../test/schemaFixture.json';
import theme from '../../theme/theme.js';
import { applicationToForm } from '../../utils/formModel.js';
import WhatIfPanel from './WhatIfPanel.jsx';

vi.mock('../../api/predict.js', () => ({ predict: vi.fn() }));

const original = {
  id: 'p_orig', score: 0.5, threshold: 0.3008, fpr_budget: 0.05, label: 'Needs review',
  factors: [{ field: 'velocity_6h', label: 'Application velocity (6 hours)', direction: 'increases', contribution: 0.6 }],
  model_version: 'feature_policy_v4', scored_at: '2026-11-18T09:30:00Z', notice: 'n',
};
const lower = {
  ...original, id: 'p_new', score: 0.2, label: 'Below review threshold',
  factors: [{ field: 'bank_months_count', label: 'Months with previous bank', direction: 'decreases', contribution: -0.2 }],
};
const draft = { ...applicationToForm(schema.fields, samples[0].application), budget: 0.05 };

/** Render with a short debounce so tests stay fast; the delay logic is the same code path. */
function setup(delayMs = 30) {
  render(
    <ThemeProvider theme={theme}>
      <WhatIfPanel result={original} fields={schema.fields} draft={draft} delayMs={delayMs} />
    </ThemeProvider>,
  );
}

/** Pick a field in the "Input to change" select. */
async function pick(user, name) {
  await user.selectOptions(screen.getByLabelText('Input to change'), name);
}

/** Choose a field and type a value into it. */
async function change(user, name, label, text) {
  await pick(user, name);
  const input = screen.getByLabelText(label);
  await user.clear(input);
  await user.type(input, text);
  return input;
}

beforeEach(() => {
  vi.mocked(predict).mockReset().mockResolvedValue(lower);
});

describe('What-if panel', () => {
  it('sends nothing until a field is chosen', () => {
    setup();
    expect(predict).not.toHaveBeenCalled();
  });

  it('debounces typing into one request with record:false and shows the delta', async () => {
    const user = userEvent.setup();
    setup(400);
    await change(user, 'velocity_6h', 'Application velocity (6 hours)', '12');
    expect(predict).not.toHaveBeenCalled();
    await waitFor(() => expect(predict).toHaveBeenCalledTimes(1), { timeout: 3000 });
    const [app, budget, opts] = vi.mocked(predict).mock.calls[0];
    expect(Object.keys(app)).toHaveLength(26);
    expect(app.velocity_6h).toBe(12);
    expect(budget).toBe(0.05);
    expect(opts.record).toBe(false);
    expect(await screen.findByTestId('delta')).toHaveTextContent('0.300 lower than the submitted 0.500');
    expect(screen.getByTestId('With your change-score')).toHaveTextContent('0.200');
    expect(screen.getByText('Months with previous bank (lowers)')).toBeInTheDocument();
  });

  it('aborts the previous request when a newer change is sent', async () => {
    const user = userEvent.setup();
    const signals = [];
    vi.mocked(predict).mockImplementation((app, budget, { signal }) => {
      signals.push(signal);
      return new Promise(() => {});
    });
    setup(10);
    const input = await change(user, 'velocity_6h', 'Application velocity (6 hours)', '7');
    await waitFor(() => expect(signals).toHaveLength(1));
    await user.type(input, '8');
    await waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
  });

  it('shows a field error and sends no request for an out-of-range value', async () => {
    const user = userEvent.setup();
    setup(150);
    await change(user, 'bank_months_count', 'Months with previous bank', '99');
    await user.tab();
    expect(await screen.findByText(/Must be from 1 to 32/)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 300));
    expect(predict).not.toHaveBeenCalled();
  });

  it('limits the change to three inputs', async () => {
    const user = userEvent.setup();
    setup(10);
    for (const n of ['velocity_6h', 'bank_months_count', 'zip_count_4w']) await pick(user, n);
    expect(screen.getByLabelText('Input to change')).toBeDisabled();
  });

  it('shows an error with Retry that re-sends, and keeps the submitted result', async () => {
    const user = userEvent.setup();
    vi.mocked(predict)
      .mockRejectedValueOnce({ kind: 'timeout', status: null, message: 'x', issues: [] })
      .mockResolvedValueOnce(lower);
    setup(10);
    await change(user, 'velocity_6h', 'Application velocity (6 hours)', '3');
    expect(await screen.findByText('The service is slow to answer')).toBeInTheDocument();
    expect(screen.getByText(/The submitted result is untouched/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Retry/ }));
    expect(await screen.findByTestId('delta')).toBeInTheDocument();
  });

  it('Reset what-if clears the changes and the comparison', async () => {
    const user = userEvent.setup();
    setup(10);
    await change(user, 'velocity_6h', 'Application velocity (6 hours)', '3');
    await screen.findByTestId('delta');
    await user.click(screen.getByRole('button', { name: 'Reset what-if' }));
    expect(screen.queryByTestId('delta')).toBeNull();
    expect(screen.queryByLabelText('Application velocity (6 hours)')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reset what-if' })).toBeNull();
  });

  it('explains when the submitted entries are gone', () => {
    render(
      <ThemeProvider theme={theme}>
        <WhatIfPanel result={original} fields={schema.fields} draft={null} />
      </ThemeProvider>,
    );
    expect(screen.getByText(/no longer in this tab/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Input to change')).toBeNull();
  });
});

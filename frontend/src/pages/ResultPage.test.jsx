/**
 * Tests for the Result page (K08): both labels with text and icon, empty factors, budget
 * switch with record:false, direct-visit empty state, and 503, timeout and network errors
 * with Retry (FR004, FR005, FR010, NFR004, NFR007). The API modules are mocked.
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { predict } from '../api/predict.js';
import { getSchema } from '../api/schema.js';
import schema from '../test/schemaFixture.json';
import { clearDraft, setDraft } from '../utils/draftStore.js';
import { applicationToForm } from '../utils/formModel.js';
import samples from '../data/sampleApplications.json';
import ResultPage from './ResultPage.jsx';

vi.mock('../api/schema.js', () => ({ getSchema: vi.fn() }));
vi.mock('../api/predict.js', () => ({ predict: vi.fn() }));

const base = {
  id: 'p_3f9a1c2d',
  score: 0.4123,
  threshold: 0.300830880968,
  fpr_budget: 0.05,
  label: 'Needs review',
  factors: [
    { field: 'velocity_6h', label: 'Applications in last 6 hours', direction: 'increases', contribution: 0.61 },
    { field: 'bank_months_count', label: 'Months with a previous bank account', direction: 'decreases', contribution: -0.12 },
  ],
  model_version: 'feature_policy_v4',
  scored_at: '2026-11-18T09:30:00Z',
  notice: 'Decision support only. Notice from the API.',
};

/** Render the page at a path with optional router state. */
function setup(state, path = '/result') {
  render(
      <MemoryRouter initialEntries={[{ pathname: path, state }]}>
        <Routes>
          <Route path="/result" element={<ResultPage />} />
          <Route path="/result/:id" element={<ResultPage />} />
          <Route path="/assess" element={<p>Assess page</p>} />
        </Routes>
      </MemoryRouter>,
  );
}

beforeEach(() => {
  clearDraft();
  vi.mocked(getSchema).mockReset().mockResolvedValue(schema);
  vi.mocked(predict).mockReset();
});

describe('Result page', () => {
  it('leads with the outcome and shows plain-language factors and an expandable chart', async () => {
    const user = userEvent.setup();
    setup({ result: base });
    expect(screen.getByRole('heading', { level: 1, name: 'Needs review' })).toBeInTheDocument();
    const label = screen.getByText('Needs review');
    expect(label.parentElement.querySelector('svg')).not.toBeNull();
    expect(screen.getByTestId('score')).toHaveTextContent('0.412');
    expect(screen.getByTestId('threshold')).toHaveTextContent('0.301');
    expect(screen.getByText('Review cutoff')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ask about this result' })).toHaveAttribute('href', '/result?panel=chat');
    expect(screen.getByText('Decision support only. Notice from the API.')).toBeInTheDocument();
    expect(screen.getByText(/feature_policy_v4/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Top factors' })).toHaveTextContent('Raises the score');
    expect(screen.queryByRole('button', { name: 'View as table: Why this score' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'View factor chart' }));
    expect(await screen.findByRole('button', { name: 'View as table: Why this score' }, { timeout: 5000 })).toBeInTheDocument();
  });

  it('shows the API label as returned, even when score and threshold look equal', () => {
    setup({ result: { ...base, score: 0.3008, label: 'Below review threshold', factors: [] } });
    const label = screen.getByText('Below review threshold');
    expect(label.parentElement.querySelector('svg')).not.toBeNull();
    expect(screen.queryByText(/safe/i)).toBeNull();
    expect(screen.getByText('No single input stood out for this application.')).toBeInTheDocument();
  });

  it('switches budget with record:false and updates in place', async () => {
    const user = userEvent.setup();
    const form = applicationToForm(schema.fields, samples[0].application);
    setDraft({ ...form, budget: 0.05 });
    vi.mocked(predict).mockResolvedValue({ ...base, fpr_budget: 0.01, threshold: 0.567526347484, label: 'Below review threshold' });
    setup({ result: base });
    await user.click(screen.getByText('Advanced options'));
    await waitFor(() => expect(screen.getByLabelText('1% FPR')).toBeEnabled());
    await user.click(screen.getByLabelText('1% FPR'));
    await waitFor(() => expect(screen.getByText('Below review threshold')).toBeInTheDocument());
    const [app, budget, opts] = vi.mocked(predict).mock.calls[0];
    expect(Object.keys(app)).toHaveLength(26);
    expect(budget).toBe(0.01);
    expect(opts.record).toBe(false);
    expect(screen.getByTestId('threshold')).toHaveTextContent('0.568');
  });

  it('shows an empty state on a direct visit and a mismatched id', () => {
    setup(undefined);
    expect(screen.getByText('No result yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assess an application' })).toHaveAttribute('href', '/assess');
    expect(screen.queryByRole('link', { name: 'Ask about this result' })).not.toBeInTheDocument();
  });

  it('shows the empty state when the id does not match the state', () => {
    setup({ result: base }, '/result/other');
    expect(screen.getByText('No result yet')).toBeInTheDocument();
  });

  it('Edit and resubmit goes to Assess and keeps the draft', async () => {
    const user = userEvent.setup();
    setDraft({ values: { velocity_6h: '5' }, notRecorded: {}, budget: 0.05 });
    setup({ result: base });
    await user.click(screen.getByRole('button', { name: 'Edit and resubmit' }));
    expect(screen.getByText('Assess page')).toBeInTheDocument();
    const { getDraft } = await import('../utils/draftStore.js');
    expect(getDraft().values.velocity_6h).toBe('5');
  });

  it('New application clears the draft', async () => {
    const user = userEvent.setup();
    setDraft({ values: { velocity_6h: '5' }, notRecorded: {}, budget: 0.05 });
    setup({ result: base });
    await user.click(screen.getByRole('button', { name: 'New application' }));
    const { getDraft } = await import('../utils/draftStore.js');
    expect(getDraft()).toBeNull();
  });

  it.each([
    ['model_unavailable', 'Model not available'],
    ['timeout', 'The service is slow to answer'],
    ['network', 'Service not reachable'],
  ])('shows a %s error on budget switch and retries', async (kind, title) => {
    const user = userEvent.setup();
    setDraft({ ...applicationToForm(schema.fields, samples[0].application), budget: 0.05 });
    vi.mocked(predict)
      .mockRejectedValueOnce({ kind, status: null, message: 'x', issues: [] })
      .mockResolvedValueOnce({ ...base, fpr_budget: 0.01 });
    setup({ result: base });
    await user.click(screen.getByText('Advanced options'));
    await waitFor(() => expect(screen.getByLabelText('1% FPR')).toBeEnabled());
    await user.click(screen.getByLabelText('1% FPR'));
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText('Needs review')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Retry/ }));
    await waitFor(() => expect(screen.queryByText(title)).toBeNull());
    expect(vi.mocked(predict)).toHaveBeenCalledTimes(2);
  });
});

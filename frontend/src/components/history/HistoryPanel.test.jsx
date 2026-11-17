/**
 * Tests for the History panel (T06, FR010, NFR004) with a mocked API: list, inline delete
 * confirm, 404 on delete, empty, error with Retry, refresh on the prediction event, and a CSV
 * download that holds summaries only.
 */
import { ThemeProvider } from '@mui/material';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deletePrediction, getPredictions } from '../../api/predictions.js';
import theme from '../../theme/theme.js';
import { notifyPrediction } from '../../utils/predictionEvents.js';
import HistoryPanel from './HistoryPanel.jsx';

vi.mock('../../api/predictions.js', () => ({ getPredictions: vi.fn(), deletePrediction: vi.fn() }));
// Spy on the download step only; the CSV text is built by the real module.
vi.mock('../../utils/historyCsv.js', async (importOriginal) => ({
  ...(await importOriginal()),
  downloadText: vi.fn(),
}));

const factor = { field: 'velocity_6h', label: 'Applications in last 6 hours', direction: 'increases', contribution: 0.6 };
const items = [
  { id: 'p_aaaaaaaa11', scored_at: '2026-11-18T09:30:00Z', score: 0.41234, threshold: 0.3008, fpr_budget: 0.05, label: 'Needs review', factors: [factor] },
  { id: 'p_bbbbbbbb22', scored_at: '2026-11-18T09:20:00Z', score: 0.1, threshold: 0.5675, fpr_budget: 0.01, label: 'Below review threshold', factors: [] },
];

/** Render the panel inside the providers it needs. */
function setup() {
  render(
    <ThemeProvider theme={theme}>
      <MemoryRouter><HistoryPanel /></MemoryRouter>
    </ThemeProvider>,
  );
}

beforeEach(() => {
  vi.mocked(getPredictions).mockReset().mockResolvedValue(items);
  vi.mocked(deletePrediction).mockReset().mockResolvedValue();
});

describe('History panel', () => {
  it('shows a skeleton, then items with label text, score and factors', async () => {
    setup();
    expect(screen.getByRole('status', { name: 'Loading history' })).toBeInTheDocument();
    expect(await screen.findByText('Needs review')).toBeInTheDocument();
    expect(screen.getByText('Below review threshold')).toBeInTheDocument();
    expect(screen.getByText('0.412')).toBeInTheDocument();
    expect(screen.getByText('Applications in last 6 hours (raises)')).toBeInTheDocument();
    expect(screen.getByText(/1% FPR budget/)).toBeInTheDocument();
  });

  it('asks inline before deleting, then removes the item', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByText('Needs review');
    await user.click(screen.getByRole('button', { name: 'Delete prediction p_aaaaaa' }));
    expect(deletePrediction).not.toHaveBeenCalled();
    const group = screen.getByRole('group', { name: 'Confirm delete p_aaaaaa' });
    await user.click(within(group).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(deletePrediction).toHaveBeenCalledWith('p_aaaaaaaa11'));
    await waitFor(() => expect(screen.queryByText('Needs review')).toBeNull());
    expect(screen.getByText('Prediction removed.')).toBeInTheDocument();
  });

  it('cancel keeps the item', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByText('Needs review');
    await user.click(screen.getByRole('button', { name: 'Delete prediction p_aaaaaa' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(deletePrediction).not.toHaveBeenCalled();
    expect(screen.getByText('Needs review')).toBeInTheDocument();
  });

  it('explains a 404 on delete and drops the stale row', async () => {
    const user = userEvent.setup();
    vi.mocked(deletePrediction).mockRejectedValue({ kind: 'unknown', status: 404, message: 'x', issues: [] });
    setup();
    await screen.findByText('Needs review');
    await user.click(screen.getByRole('button', { name: 'Delete prediction p_aaaaaa' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('That prediction is no longer in the session history.')).toBeInTheDocument();
    expect(screen.queryByText('Needs review')).toBeNull();
  });

  it('shows the empty state with a way forward', async () => {
    vi.mocked(getPredictions).mockResolvedValue([]);
    setup();
    expect(await screen.findByText('No predictions yet in this session')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assess an application' })).toHaveAttribute('href', '/assess');
    expect(screen.getByRole('button', { name: /Export CSV/ })).toBeDisabled();
  });

  it('shows an error with Retry and recovers', async () => {
    const user = userEvent.setup();
    vi.mocked(getPredictions).mockRejectedValueOnce({ code: 'ERR_NETWORK', message: 'Network Error' });
    setup();
    expect(await screen.findByText('Service not reachable')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Retry/ }));
    expect(await screen.findByText('Needs review')).toBeInTheDocument();
  });

  it('refetches when a prediction is recorded in this tab', async () => {
    setup();
    await screen.findByText('Needs review');
    vi.mocked(getPredictions).mockResolvedValue([{ ...items[0], id: 'p_cccccccc33', score: 0.9 }, ...items]);
    act(() => notifyPrediction());
    expect(await screen.findByText('0.900')).toBeInTheDocument();
    expect(getPredictions).toHaveBeenCalledTimes(2);
  });

  it('exports a CSV of the items on screen', async () => {
    const user = userEvent.setup();
    const { downloadText } = await import('../../utils/historyCsv.js');
    vi.mocked(downloadText).mockClear();
    setup();
    await screen.findByText('Needs review');
    await user.click(screen.getByRole('button', { name: /Export CSV/ }));
    expect(downloadText).toHaveBeenCalledTimes(1);
    const [text, name] = vi.mocked(downloadText).mock.calls[0];
    expect(name).toMatch(/^screening-history-\d{8}-\d{4}\.csv$/);
    expect(text.split('\r\n')[0]).toBe('id,scored_at,score,label,fpr_budget,threshold,top_factors');
    expect(text).toContain('p_aaaaaaaa11');
  });
});

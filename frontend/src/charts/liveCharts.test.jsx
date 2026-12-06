/** Score histogram and factor chart tests with mocked API and stubbed Plot: bins, live markers, directions, polling, helpers. */
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getPredictions } from '../api/predictions.js';
import { getScoreDistribution } from '../api/stats.js';
import { notifyPrediction } from '../utils/predictionEvents.js';
import FactorChart from './FactorChart.jsx';
import ScoreChart from './ScoreChart.jsx';
import usePredictionFeed from './usePredictionFeed.js';
import { buildFactorFigure, buildScoreFigure } from './figures.js';
import { binShares, logShareAxis, markerHeights, sortFactors, summariseFactors, summariseScores } from './chartData.js';

vi.mock('../api/stats.js', () => ({ getScoreDistribution: vi.fn() }));
vi.mock('../api/predictions.js', () => ({ getPredictions: vi.fn() }));
// The stub prints each trace name with its point count so tests can see what would be drawn.
vi.mock('./Plot.js', () => ({
  default: ({ data, layout }) => (
    <div data-testid="plot" data-shapes={layout.shapes?.length ?? 0} data-annotations={(layout.annotations ?? []).map((a) => a.text).join('|')}>
      {data.map((t) => `${t.name ?? 'x'}:${t.x.length}`).join('|')}
    </div>
  ),
}));

const dist = {
  source: 'v4 champion on the test sample', sample_rows: 100,
  bin_edges: [0, 0.5, 1], classes: { fraud: [2, 8], legit: [89, 1] },
  thresholds: {
    '0.05': { value: 0.30083, tp: 8, fp: 1 }, '0.01': { value: 0.56753, tp: 4, fp: 0 },
  },
};
const rec = (id, score, label = 'Needs review') => ({ id, scored_at: '2026-11-17T10:00:00Z', score, threshold: 0.30083, fpr_budget: 0.05, label });
const factors = [
  { field: 'a', label: 'Credit risk score', direction: 'increases', contribution: 0.4 },
  { field: 'b', label: 'Bank months', direction: 'decreases', contribution: -0.9 },
  { field: 'c', label: 'Velocity 6h', direction: 'increases', contribution: 0.1 },
];

beforeEach(() => {
  vi.clearAllMocks();
  getScoreDistribution.mockResolvedValue(dist);
  getPredictions.mockResolvedValue([]);
});

describe('ScoreChart', () => {
  it('draws both classes, a marker trace and both threshold lines with 3 dp labels', async () => {
    getPredictions.mockResolvedValue([rec('p1', 0.41)]);
    render(<ScoreChart />);
    const plot = await screen.findByTestId('plot');
    await waitFor(() => expect(plot).toHaveTextContent('Your scored cases:1'));
    expect(plot).toHaveTextContent('Legitimate cases:2');
    expect(plot).toHaveTextContent('Fraud cases:2');
    expect(plot.dataset.shapes).toBe('2');
    expect(plot.dataset.annotations).toBe('5% budget: 0.301|1% budget: 0.568');
    expect(screen.getByText(/Your latest model score 0.410 is at or above the 5% review threshold \(0.301\): Needs review/)).toBeInTheDocument();
  });

  it('adds a marker after a new prediction signal without a reload', async () => {
    render(<ScoreChart />);
    await screen.findByTestId('plot');
    getPredictions.mockResolvedValue([rec('p2', 0.7), rec('p1', 0.1, 'Below review threshold')]);
    act(() => notifyPrediction());
    await waitFor(() => expect(screen.getByTestId('plot')).toHaveTextContent('Your scored cases:2'));
  });

  it('polls on an interval while visible and stops polling when hidden', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      render(<ScoreChart />);
      await screen.findByTestId('plot');
      const base = getPredictions.mock.calls.length;
      await act(async () => { await vi.advanceTimersByTimeAsync(10100); });
      expect(getPredictions.mock.calls.length).toBeGreaterThan(base);
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      act(() => { document.dispatchEvent(new Event('visibilitychange')); });
      const hiddenAt = getPredictions.mock.calls.length;
      await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
      expect(getPredictions.mock.calls.length).toBe(hiddenAt);
    } finally {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      vi.useRealTimers();
    }
  });

  it('keeps the same items when a poll finds the history unchanged, so the chart is not redrawn (P14)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      getPredictions.mockImplementation(async () => [rec('p1', 0.41)]);
      const { result } = renderHook(() => usePredictionFeed());
      await waitFor(() => expect(result.current.status).toBe('success'));
      const first = result.current.items;
      const calls = getPredictions.mock.calls.length;
      await act(async () => { await vi.advanceTimersByTimeAsync(3100); });
      expect(getPredictions.mock.calls.length).toBeGreaterThan(calls);
      expect(result.current.items).toBe(first);
      getPredictions.mockImplementation(async () => [rec('p2', 0.7), rec('p1', 0.41)]);
      await act(async () => { await vi.advanceTimersByTimeAsync(3100); });
      expect(result.current.items.map((i) => i.id)).toEqual(['p2', 'p1']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows an error with Retry when the distribution cannot load', async () => {
    getScoreDistribution.mockRejectedValueOnce(new Error('network'));
    render(<ScoreChart />);
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('plot')).toBeInTheDocument();
  });

  it('offers the bins and cases as a table', async () => {
    getPredictions.mockResolvedValue([rec('p1', 0.41)]);
    render(<ScoreChart />);
    await screen.findByTestId('plot');
    await userEvent.click(screen.getByRole('button', { name: 'View as table: Where a case sits' }));
    expect(screen.getByRole('table', { name: 'Model score distribution' })).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Your scored cases' })).toBeInTheDocument();
  });

  it('shortens threshold labels on narrow screens', () => {
    const { layout } = buildScoreFigure(dist, [], true);
    expect(layout.annotations.map((a) => a.text)).toEqual(['5%: 0.301', '1%: 0.568']);
  });
});

describe('FactorChart', () => {
  it('renders raises and lowers traces, the text summary and a table sorted by size', async () => {
    render(<FactorChart factors={factors} />);
    expect(await screen.findByTestId('plot')).toHaveTextContent('Raises the score:2|Lowers the score:1');
    expect(screen.getByText(/Raises the score: Credit risk score \(\+0.40\), Velocity 6h \(\+0.10\)\./)).toBeInTheDocument();
    expect(screen.getByText(/Lowers the score: Bank months \(-0.90\)\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'View as table: Why this score' }));
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Bank months'); // largest absolute contribution first
  });

  it('shows a short message when there are no factors', async () => {
    render(<FactorChart factors={[]} />);
    expect(await screen.findByRole('status')).toHaveTextContent('No factors to chart');
    expect(screen.queryByTestId('plot')).toBeNull();
  });

  it('labels the log-odds axis and splits the two directions', () => {
    const { traces, layout } = buildFactorFigure(sortFactors(factors));
    expect(layout.xaxis.title.text).toMatch(/log-odds/);
    expect(traces.map((t) => t.name)).toEqual(['Raises the score', 'Lowers the score']);
  });
});

describe('chart helpers', () => {
  it('turns counts into per-class shares and leaves empty bins as gaps', () => {
    const s = binShares({ ...dist, classes: { fraud: [0, 10], legit: [45, 45] } });
    expect(s.fraud).toEqual([null, 1]);
    expect(s.legit).toEqual([0.5, 0.5]);
    expect(s.centres).toEqual([0.25, 0.75]);
  });

  it('picks a log axis covering the smallest share', () => {
    const ax = logShareAxis([0.004, 0.5, null]);
    expect(ax.range[0]).toBe(-3);
    expect(ax.ticktext[0]).toBe('1%');
    expect(ax.ticktext.at(-1)).toBe('100%');
  });

  it('stacks markers that share a bin', () => {
    const ys = markerHeights([{ score: 0.41 }, { score: 0.412 }, { score: 0.9 }], 0.025);
    expect(ys[1]).toBeGreaterThan(ys[0]);
    expect(ys[2]).toBe(ys[0]);
  });

  it('summarises from the data only', () => {
    expect(summariseScores(dist, [])).toContain('flags 8 of 10 fraud cases and 1 of 90 legitimate cases');
    expect(summariseFactors(sortFactors(factors))).toContain('Lowers the score: Bank months (-0.90).');
  });
});

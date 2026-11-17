/**
 * Tests for the monthly and category charts with a mocked API and a stubbed Plot component:
 * rendering, feature change refetch, month change, Reset to defaults, empty state, and
 * error with Retry. Also covers the pure summary helpers.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getCategoryStats, getMonthlyStats } from '../api/stats.js';
import CategoryChart from './CategoryChart.jsx';
import MonthlyChart from './MonthlyChart.jsx';
import { levelLabel, summariseCategory, summariseMonthly } from './chartData.js';

vi.mock('../api/stats.js', () => ({ getMonthlyStats: vi.fn(), getCategoryStats: vi.fn() }));
// Plotly needs a real canvas; the stub exposes the traces so tests can read what would be drawn.
vi.mock('./Plot.js', () => ({
  default: ({ data }) => <div data-testid="plot">{data.map((t) => t.name).filter(Boolean).join('|')}</div>,
}));

const FEATURES = [
  { name: 'payment_type', label: 'Credit payment plan', kind: 'category' },
  { name: 'email_is_free', label: 'Free email domain', kind: 'binary' },
];
const monthly = {
  source: 'BAF Base', ci: '95% Wilson', dev_months: [0, 5], test_months: [6, 7],
  rows: [
    { month: 0, n: 1000, frauds: 10, rate: 1.0, ci_low: 0.5, ci_high: 1.8 },
    { month: 7, n: 2000, frauds: 40, rate: 2.0, ci_low: 1.5, ci_high: 2.7 },
  ],
};
/** Build a category response for the requested feature and months. */
const category = (feature = 'payment_type', months = [0, 5]) => ({
  feature, months, features: FEATURES, overall: { n: 3000, frauds: 30, rate: 1.0 },
  levels: [
    { level: feature === 'email_is_free' ? 1 : 'AA', n: 1000, frauds: 5, rate: 0.5, ci_low: 0.2, ci_high: 1.1 },
    { level: feature === 'email_is_free' ? 0 : 'AB', n: 2000, frauds: 25, rate: 1.25, ci_low: 0.8, ci_high: 1.8 },
  ],
});

beforeEach(() => {
  vi.clearAllMocks();
  getMonthlyStats.mockResolvedValue(monthly);
  getCategoryStats.mockImplementation(async ({ feature, months }) => category(feature, months));
});

describe('MonthlyChart', () => {
  it('renders the plot, a data-driven summary and a table view', async () => {
    render(<MonthlyChart />);
    expect(await screen.findByTestId('plot')).toHaveTextContent('Fraud rate (%)');
    expect(screen.getByText(/rose from 1.00% in month 0 to 2.00% in month 7/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'View as table: Fraud rate by month' }));
    expect(screen.getByRole('table', { name: 'Fraud rate by month' })).toBeInTheDocument();
  });

  it('names the table button from its visible text and keeps interactive content out of role=img', async () => {
    const { container } = render(<MonthlyChart />);
    await screen.findByTestId('plot');
    const btn = screen.getByRole('button', { name: 'View as table: Fraud rate by month' });
    // WCAG 2.5.3: the accessible name must start with the visible label.
    expect(btn.getAttribute('aria-label').startsWith(btn.textContent)).toBe(true);
    const dl = screen.getByRole('button', { name: /^Download PNG: /i });
    expect(dl.getAttribute('aria-label').startsWith(dl.textContent)).toBe(true);
    // axe nested-interactive: the plot wrapper is a labelled figure that carries the summary.
    const fig = screen.getByRole('figure', { name: 'Fraud rate by month' });
    expect(fig).toHaveAccessibleDescription(/rose from 1.00% in month 0/);
    const interactive = 'a[href],button,input,select,textarea,[tabindex],[role=button]';
    container.querySelectorAll('[role=img]').forEach((el) => expect(el.querySelector(interactive)).toBeNull());
  });

  it('shows an error with Retry and recovers', async () => {
    getMonthlyStats.mockRejectedValueOnce(new Error('network'));
    render(<MonthlyChart />);
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('plot')).toBeInTheDocument();
    expect(getMonthlyStats).toHaveBeenCalledTimes(2);
  });
});

describe('CategoryChart', () => {
  it('loads the default feature and months 0-5', async () => {
    render(<CategoryChart />);
    await screen.findByTestId('plot');
    expect(getCategoryStats).toHaveBeenCalledWith(expect.objectContaining({ feature: 'payment_type', months: [0, 5] }));
    expect(screen.getByRole('status')).toHaveTextContent('Months 0 to 5: 3,000 applications.');
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });

  it('refetches when the feature changes, and Reset restores the defaults', async () => {
    render(<CategoryChart />);
    await screen.findByTestId('plot');
    await userEvent.click(screen.getByRole('combobox', { name: /group by/i }));
    await userEvent.click(await screen.findByRole('option', { name: 'Free email domain' }));
    await waitFor(() => expect(getCategoryStats).toHaveBeenLastCalledWith(expect.objectContaining({ feature: 'email_is_free' })));

    const reset = screen.getByRole('button', { name: 'Reset' });
    expect(reset).toBeEnabled();
    await userEvent.click(reset);
    await waitFor(() => expect(getCategoryStats).toHaveBeenLastCalledWith(expect.objectContaining({ feature: 'payment_type', months: [0, 5] })));
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });

  it('refetches with the new month range when the slider commits', async () => {
    render(<CategoryChart />);
    await screen.findByTestId('plot');
    const last = screen.getByRole('slider', { name: 'Last month' });
    // The hidden range input is what keyboards and assistive tech drive; a change commits the value.
    fireEvent.change(last, { target: { value: 7 } });
    await waitFor(() => expect(getCategoryStats).toHaveBeenLastCalledWith(expect.objectContaining({ months: [0, 7] })));
  });

  it('shows the empty state with a Reset action when no groups match', async () => {
    getCategoryStats.mockResolvedValue({ ...category(), levels: [] });
    render(<CategoryChart />);
    expect(await screen.findByText(/No data for this selection/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset filters' })).toBeInTheDocument();
  });

  it('shows an error with Retry', async () => {
    getCategoryStats.mockRejectedValueOnce(new Error('network'));
    render(<CategoryChart />);
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('plot')).toBeInTheDocument();
  });
});

describe('chart helpers', () => {
  it('labels binary levels as No and Yes', () => {
    expect(levelLabel(1, 'binary')).toBe('Yes');
    expect(levelLabel('0', 'binary')).toBe('No');
    expect(levelLabel('AA', 'category')).toBe('AA');
  });

  it('summarises from the data only', () => {
    expect(summariseMonthly(monthly.rows, [6, 7])).toContain('Highest month: 7 at 2.00% (2,000 applications)');
    const text = summariseCategory(category(), 'Credit payment plan', 'category');
    expect(text).toContain('Highest: AB at 1.25%');
    expect(text).toContain('Lowest: AA at 0.50%');
  });
});

/**
 * Overview page tests (FR006, OOS03, NFR004): every figure comes from the mocked API responses,
 * the loading, partial-failure and total-failure states each offer a recovery action, and the
 * decision-support and synthetic-data wording is present.
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getModelCard } from '../api/model.js';
import { predict } from '../api/predict.js';
import { getSchema } from '../api/schema.js';
import { getMonthlyStats } from '../api/stats.js';
import samples from '../data/sampleApplications.json';
import schemaFixture from '../test/schemaFixture.json';
import { clearDraft, getDraft } from '../utils/draftStore.js';
import OverviewPage from './OverviewPage.jsx';

vi.mock('../api/model.js', () => ({ getModelCard: vi.fn() }));
vi.mock('../api/predict.js', () => ({ predict: vi.fn() }));
vi.mock('../api/schema.js', () => ({ getSchema: vi.fn() }));
vi.mock('../api/stats.js', () => ({ getMonthlyStats: vi.fn() }));
// The chart is covered by its own tests; here it is replaced by a stub so no Plotly loads.
vi.mock('../charts/lazy.jsx', () => ({ MonthlyChart: () => <div>monthly chart stub</div> }));

const model = {
  name: 'CatBoost champion',
  experiment: 'feature_policy_v4',
  headline_budget: 0.05,
  budgets: [
    { label: '5% FPR budget', fpr_budget: 0.05, threshold: 0.3008, test_recall: 0.5114, test_fpr: 0.03584, test_precision: 0.1689, pr_auc: 0.2127, roc_auc: 0.8821, fraud_cases: 702, tp: 359, fp: 1000, fn: 343, tn: 9000 },
    { label: '1% FPR budget', fpr_budget: 0.01, threshold: 0.5675, test_recall: 0.2179, test_fpr: 0.00619, test_precision: 0.3341, pr_auc: 0.2127, roc_auc: 0.8821, fraud_cases: 702, tp: 153, fp: 200, fn: 549, tn: 9800 },
  ],
  fairness_note: 'Fairness note text from the API.',
  limitations: ['Limit one from the API.', 'Limit two from the API.'],
};

const monthly = {
  dev_months: [0, 5],
  test_months: [6, 7],
  rows: [
    { month: 0, n: 100, frauds: 1 },
    { month: 5, n: 300, frauds: 5 },
    { month: 6, n: 200, frauds: 4 },
    { month: 7, n: 400, frauds: 2 },
  ],
};

const networkError = { kind: 'network', status: null, message: 'x', issues: [] };

function SampleResult() {
  return <h1>{useLocation().state?.result?.label}</h1>;
}

/** Render the page inside the providers the app uses. */
function setup() {
  return render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/result" element={<SampleResult />} />
        </Routes>
      </MemoryRouter>,
  );
}

beforeEach(() => {
  clearDraft();
  vi.mocked(predict).mockReset();
  vi.mocked(getModelCard).mockReset().mockResolvedValue(model);
  vi.mocked(getMonthlyStats).mockReset().mockResolvedValue(monthly);
  vi.mocked(getSchema).mockReset().mockResolvedValue(schemaFixture);
});

describe('Overview page', () => {
  it('scores the built-in sample in one click and preserves an editable draft', async () => {
    const user = userEvent.setup();
    const application = samples.find(({ id }) => id === 'V02').application;
    vi.mocked(predict).mockResolvedValue({ label: 'Needs review' });
    setup();
    await user.click(screen.getByRole('button', { name: 'Try a sample' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Needs review' })).toBeInTheDocument();
    expect(predict).toHaveBeenCalledExactlyOnceWith(application, 0.05, { signal: expect.any(AbortSignal) });
    expect(getDraft().values.name_email_similarity).toBe(String(application.name_email_similarity));
  });

  it('lets the user retry a sample when scoring fails', async () => {
    const user = userEvent.setup();
    vi.mocked(predict).mockRejectedValueOnce(networkError).mockResolvedValue({ label: 'Needs review' });
    setup();
    await user.click(screen.getByRole('button', { name: 'Try a sample' }));
    await user.click(await screen.findByRole('button', { name: 'Retry: score the sample' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Needs review' })).toBeInTheDocument();
  });

  it('shows skeletons while loading, then figures taken from the API', async () => {
    setup();
    expect(screen.getByLabelText('Loading Applications')).toBeInTheDocument();
    expect(await screen.findByText('1,000')).toBeInTheDocument(); // 100 + 300 + 200 + 400
    expect(screen.getByText('12')).toBeInTheDocument(); // 1 + 5 + 4 + 2 confirmed frauds
    expect(screen.getByText('400 development, 600 test')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Applications and fraud by period' });
    expect(within(table).getByText('1.50%')).toBeInTheDocument(); // development 6 of 400
    expect(within(table).getByText('1.00%')).toBeInTheDocument(); // test 6 of 600
  });

  it('shows thresholds and test metrics from the model card, plus the fairness note', async () => {
    setup();
    expect(await screen.findByText('0.301')).toBeInTheDocument();
    expect(screen.getByText('0.568')).toBeInTheDocument();
    expect(screen.getByText('51.14%')).toBeInTheDocument();
    expect(screen.getByText('3.584%')).toBeInTheDocument();
    expect(screen.getByText('Fairness note text from the API.')).toBeInTheDocument();
    expect(screen.getByText('Limit two from the API.')).toBeInTheDocument();
    expect(screen.getByText('Unequal false alarms by age')).toBeInTheDocument();
  });

  it('shows PR-AUC and the cases found, computed from tp and fraud_cases in the model card', async () => {
    setup();
    expect(await screen.findByText('359 of 702')).toBeInTheDocument(); // tile
    expect(screen.getByText('0.2127')).toBeInTheDocument(); // PR-AUC tile
    expect(screen.getByText(/PR-AUC 0\.2127, ROC-AUC 0\.8821/)).toBeInTheDocument(); // model panel caption
    expect(screen.getByText(/359 of\s+702 fraud cases were found/)).toBeInTheDocument();
  });

  it('states what the tool does not do, the synthetic-data notice and the input groups', async () => {
    setup();
    expect(await screen.findByText(/never approves, rejects or blocks/i)).toBeInTheDocument();
    expect(screen.getByText(/Nothing you enter is stored/)).toBeInTheDocument();
    expect(screen.getByText(/Age, income and employment status are not model inputs/)).toBeInTheDocument();
    expect(await screen.findByText(schemaFixture.sections[0].title)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Enter an application' })).toHaveAttribute('href', '/assess');
    expect(screen.getByRole('link', { name: 'Explore by month and group in Insights' })).toHaveAttribute('href', '/insights');
  });

  it('keeps the rest of the page when only the model card fails, and retries it', async () => {
    vi.mocked(getModelCard).mockRejectedValueOnce(networkError);
    const user = userEvent.setup();
    setup();
    expect(await screen.findByText('1,000')).toBeInTheDocument();
    const retries = await screen.findAllByRole('button', { name: 'Retry: load the model card' });
    await user.click(retries[0]);
    expect(await screen.findByText('0.301')).toBeInTheDocument();
  });

  it('shows one service notice with Retry when every request fails, then recovers', async () => {
    [getModelCard, getMonthlyStats, getSchema].forEach((fn) => vi.mocked(fn).mockRejectedValueOnce(networkError));
    const user = userEvent.setup();
    setup();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Service not reachable');
    expect(screen.getByRole('link', { name: 'Enter an application' })).toBeInTheDocument(); // header stays
    await user.click(screen.getByRole('button', { name: 'Retry: load the overview' }));
    expect(await screen.findByText('1,000')).toBeInTheDocument();
  });

  it('never presents age, income or employment as a reason (OOS07)', async () => {
    setup();
    await screen.findByText('1,000');
    const text = document.body.textContent;
    expect(text).toMatch(/are not model inputs/);
    expect(text).not.toMatch(/because of (the )?(age|income|employment)/i);
  });
});

/**
 * Home page tests (T16, FR006, FR009, NFR004, OOS03): the figures come from the mocked API
 * responses, scoring an example posts its synthetic application and opens the result with the
 * draft kept for the budget switch, a scoring failure offers Retry, and a question asked here
 * starts the shared conversation and moves to the Assistant page.
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getModelCard } from '../api/model.js';
import { predict } from '../api/predict.js';
import { getSchema } from '../api/schema.js';
import { getMonthlyStats } from '../api/stats.js';
import { EXAMPLES } from '../data/examples.js';
import { AssistantContext } from '../hooks/useAssistant.js';
import schemaFixture from '../test/schemaFixture.json';
import { clearDraft, getDraft } from '../utils/draftStore.js';
import HomePage from './HomePage.jsx';

vi.mock('../api/model.js', () => ({ getModelCard: vi.fn() }));
vi.mock('../api/schema.js', () => ({ getSchema: vi.fn() }));
vi.mock('../api/stats.js', () => ({ getMonthlyStats: vi.fn() }));
vi.mock('../api/predict.js', () => ({ predict: vi.fn() }));

const model = {
  headline_budget: 0.05,
  budgets: [{ label: '5% FPR budget', fpr_budget: 0.05, threshold: 0.3008, pr_auc: 0.2127, fraud_cases: 702, tp: 359 }],
};
const monthly = {
  dev_months: [0, 5],
  test_months: [6, 7],
  rows: [{ month: 0, n: 600, frauds: 3 }, { month: 7, n: 400, frauds: 9 }],
};
const networkError = { kind: 'network', status: null, message: 'x', issues: [] };

/** Shows where the router went and the result handed over, so the test can read both. */
function Landing() {
  const { pathname, state } = useLocation();
  return <p data-testid="landing">{`${pathname} ${state?.result?.label ?? ''}`}</p>;
}

/**
 * Render the home page with a stand-in for the shell's assistant state.
 *
 * @param {object} [chat] Chat state; `ask` is a mock by default.
 * @returns {{ask: import('vitest').Mock}} The ask mock.
 */
function setup(chat = { ask: vi.fn(), messages: [], busy: false }) {
  render(
    <AssistantContext.Provider value={{ chat, fraudlm: 'off', openDrawer: vi.fn() }}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="*" element={<Landing />} />
        </Routes>
      </MemoryRouter>
    </AssistantContext.Provider>,
  );
  return chat;
}

beforeEach(() => {
  clearDraft();
  vi.mocked(getModelCard).mockReset().mockResolvedValue(model);
  vi.mocked(getMonthlyStats).mockReset().mockResolvedValue(monthly);
  vi.mocked(getSchema).mockReset().mockResolvedValue(schemaFixture);
  vi.mocked(predict).mockReset();
});

describe('Home page', () => {
  it('says what the tool is and offers both ways in', async () => {
    setup();
    expect(screen.getByRole('heading', { level: 1, name: 'Does this new account need a second look?' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try an example' })).toHaveAttribute('href', '#examples');
    expect(screen.getByRole('link', { name: 'Check my own application' })).toHaveAttribute('href', '/assess');
    expect(screen.getByText(/a fraud analyst makes every call/i)).toBeInTheDocument();
    await screen.findByText('1,000');
  });

  it('shows figures computed from the API responses', async () => {
    setup();
    expect(await screen.findByText('1,000')).toBeInTheDocument(); // 600 + 400 applications
    expect(screen.getByText('1.20%')).toBeInTheDocument(); // 12 of 1,000
    expect(screen.getByText('confirmed fraud (12 applications)')).toBeInTheDocument();
    expect(await screen.findByText('26')).toBeInTheDocument(); // schema fields
    expect(screen.getByText('359/702')).toBeInTheDocument();
  });

  it('scores an example and opens its result, keeping the draft for the budget switch', async () => {
    const user = userEvent.setup();
    vi.mocked(predict).mockResolvedValue({ id: 'r1', label: 'Needs review', score: 0.9 });
    setup();
    await screen.findByText('26');
    const example = EXAMPLES[2];
    await user.click(screen.getByRole('button', { name: `Score example: ${example.title}` }));
    expect(await screen.findByTestId('landing')).toHaveTextContent('/result Needs review');
    const [application, budget] = vi.mocked(predict).mock.calls[0];
    expect(application).toEqual(example.application);
    expect(budget).toBe(0.05);
    expect(getDraft()).toMatchObject({ budget: 0.05 });
    expect(Object.keys(getDraft().values)).toHaveLength(26);
  });

  it('shows a notice with Retry when scoring fails, and the retry succeeds', async () => {
    const user = userEvent.setup();
    vi.mocked(predict).mockRejectedValueOnce(networkError).mockResolvedValueOnce({ id: 'r2', label: 'Below review threshold' });
    setup();
    await user.click(screen.getByRole('button', { name: `Score example: ${EXAMPLES[0].title}` }));
    expect(await screen.findByText('Service not reachable')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry: score this example' }));
    expect(await screen.findByTestId('landing')).toHaveTextContent('/result Below review threshold');
  });

  it('starts a conversation from a quick question and moves to the Assistant page', async () => {
    const user = userEvent.setup();
    const chat = setup();
    await user.click(screen.getByRole('button', { name: 'What does this tool not do?' }));
    expect(chat.ask).toHaveBeenCalledWith('What does this tool not do?');
    expect(await screen.findByTestId('landing')).toHaveTextContent('/assistant');
  });

  it('sends a typed question to the assistant', async () => {
    const user = userEvent.setup();
    const chat = setup();
    await user.type(screen.getByLabelText('Your question'), 'What is a money mule account?{Enter}');
    await waitFor(() => expect(chat.ask).toHaveBeenCalledWith('What is a money mule account?'));
  });

  it('never names age, income or employment as a reason (OOS07)', async () => {
    setup();
    await screen.findByText('1,000');
    const text = document.body.textContent;
    expect(text).toMatch(/Age, income and job are left out on purpose/);
    expect(text).not.toMatch(/because of (the )?(age|income|employment)/i);
  });
});

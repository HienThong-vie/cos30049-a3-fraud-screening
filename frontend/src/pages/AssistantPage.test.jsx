/**
 * Assistant page tests (T16, K09, D4, NFR004): topic cards before the first question, the
 * "Fraud in general" questions only when FraudLM is ready, the shared conversation, and the
 * latest result offered as context with a way to drop it. The chat API is mocked.
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendChat } from '../api/chat.js';
import { AssistantContext } from '../hooks/useAssistant.js';
import useChat from '../hooks/useChat.js';
import { clearLastResult, setCurrentResult } from '../utils/currentResult.js';
import AssistantPage from './AssistantPage.jsx';

vi.mock('../api/chat.js', async (orig) => ({ ...(await orig()), sendChat: vi.fn() }));
vi.mock('../api/predictions.js', () => ({ getPredictions: vi.fn().mockResolvedValue([]) }));

const reply = { reply: 'The model score ranks applications.', source: 'template', intent: 'score', sources: [], note: null, disclaimer: 'Decision support only.' };
const result = {
  id: 'p_1', score: 0.62, threshold: 0.3008, fpr_budget: 0.05, label: 'Needs review',
  factors: [{ field: 'velocity_6h', label: 'Application velocity (6 hours)', direction: 'increases', contribution: 0.42 }],
};

/** Host that owns the chat state the way AppShell does and shares it through the context. */
function Host({ fraudlm }) {
  const chat = useChat();
  return (
    <AssistantContext.Provider value={{ chat, fraudlm, openDrawer: vi.fn() }}>
      <MemoryRouter><AssistantPage /></MemoryRouter>
    </AssistantContext.Provider>
  );
}

beforeEach(() => {
  vi.mocked(sendChat).mockReset().mockResolvedValue(reply);
});

afterEach(() => {
  act(() => clearLastResult());
});

describe('Assistant page', () => {
  it('shows topic cards and hides the model-only questions when FraudLM is off', () => {
    render(<Host fraudlm="off" />);
    expect(screen.getByRole('heading', { level: 1, name: 'What would you like to know?' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The model' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Fraud in general' })).toBeNull();
    expect(screen.getByRole('status', { name: 'Answer mode: Prepared answers' })).toBeInTheDocument();
  });

  it('offers general fraud questions when FraudLM is ready', () => {
    render(<Host fraudlm="ready" />);
    expect(screen.getByRole('heading', { name: 'Fraud in general' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'What is account takeover fraud?' })).toBeInTheDocument();
  });

  it('asks a topic question and shows the answer in the conversation', async () => {
    const user = userEvent.setup();
    render(<Host fraudlm="off" />);
    await user.click(screen.getByRole('button', { name: 'What does my score mean?' }));
    expect(await screen.findByText('The model score ranks applications.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Your conversation' })).toBeInTheDocument();
    expect(sendChat).toHaveBeenCalledWith({ message: 'What does my score mean?' }, expect.anything());
  });

  it('uses the latest result as context until the analyst drops it', async () => {
    const user = userEvent.setup();
    // A result opened earlier in the session, then the result page was left.
    act(() => { setCurrentResult(result); setCurrentResult(null); });
    render(<Host fraudlm="off" />);
    expect(screen.getByText('Answers use this result:')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Why this result?' }));
    const body = vi.mocked(sendChat).mock.calls[0][0];
    expect(Object.keys(body.context).sort()).toEqual(['factors', 'fpr_budget', 'label', 'score', 'threshold']);
    await user.click(screen.getByRole('button', { name: 'Stop using it' }));
    expect(screen.queryByText('Answers use this result:')).toBeNull();
    expect(screen.getByRole('link', { name: 'check an application' })).toHaveAttribute('href', '/assess');
  });
});

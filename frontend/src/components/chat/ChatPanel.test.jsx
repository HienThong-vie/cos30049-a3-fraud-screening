/**
 * Chat panel tests (K09, FR009, NFR004, NFR005): sending and replies, suggestion chips, the
 * five-field context payload, history-id context, error states with Retry, the 500-character
 * limit and the accessible log. The API module is mocked.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sendChat } from '../../api/chat.js';
import { getPredictions } from '../../api/predictions.js';
import useChat from '../../hooks/useChat.js';
import ChatPanel from './ChatPanel.jsx';

vi.mock('../../api/chat.js', async (orig) => ({ ...(await orig()), sendChat: vi.fn() }));
vi.mock('../../api/predictions.js', () => ({ getPredictions: vi.fn() }));

const reply = { reply: 'The model score ranks applications.', source: 'template', intent: 'score', sources: [], note: null, disclaimer: 'Decision support only.' };

const result = {
  id: 'abc',
  score: 0.4123,
  threshold: 0.3008,
  fpr_budget: 0.05,
  label: 'Needs review',
  notice: 'Decision support only.',
  model_version: 'v4',
  scored_at: '2026-11-17T00:00:00Z',
  factors: [{ field: 'velocity_6h', label: 'Velocity', direction: 'increases', contribution: 0.42 }],
};

/** Host that owns the chat state the way AppShell does. */
function Host({ open = null, predictionId }) {
  const chat = useChat();
  return <ChatPanel chat={chat} result={open} predictionId={predictionId} />;
}

/** Render the panel inside the theme. */
const setup = (open) => render(<><Host open={open} /></>);

beforeEach(() => {
  vi.mocked(sendChat).mockReset().mockResolvedValue(reply);
  vi.mocked(getPredictions).mockReset().mockResolvedValue([]);
});

describe('Chat panel', () => {
  it('sends a typed question with Enter and shows the reply with a Template answer tag', async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByRole('log')).toHaveAttribute('aria-live', 'polite');
    const beforeSend = Date.now();
    await user.type(screen.getByLabelText('Your question'), 'What is the threshold?{Enter}');
    expect(sendChat).toHaveBeenCalledWith({ message: 'What is the threshold?' }, expect.anything());
    const timestamp = screen.getByText('You', { exact: true }).parentElement.querySelector('time');
    expect(timestamp).toHaveTextContent(/\d{2}:\d{2}/);
    expect(Date.parse(timestamp.dateTime)).toBeGreaterThanOrEqual(beforeSend);
    expect(Date.parse(timestamp.dateTime)).toBeLessThanOrEqual(Date.now());
    expect(await screen.findByText('The model score ranks applications.')).toBeInTheDocument();
    expect(screen.getByText('Template answer')).toBeInTheDocument();
    expect(screen.getByLabelText('Your question')).toHaveValue('');
  });

  it('keeps a new line on Shift+Enter without sending', async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText('Your question'), 'a{Shift>}{Enter}{/Shift}b');
    expect(sendChat).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Your question')).toHaveValue('a\nb');
  });

  it('shows the note of an answer when the service gives one', async () => {
    vi.mocked(sendChat).mockResolvedValue({ ...reply, note: 'Language model was unavailable.' });
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Is the model fair?' }));
    expect(await screen.findByText('Language model was unavailable.')).toBeInTheDocument();
  });

  it('offers a chip for each supported intent and sends its text', async () => {
    const user = userEvent.setup();
    setup();
    const group = screen.getByRole('group', { name: 'Suggested questions' });
    expect(within(group).getAllByRole('button').length).toBeGreaterThanOrEqual(8);
    await user.click(screen.getByRole('button', { name: 'What is the review threshold?' }));
    expect(sendChat).toHaveBeenCalledWith({ message: 'What is the review threshold?' }, expect.anything());
  });

  it('sends only the five summary fields as context when a result is open', async () => {
    const user = userEvent.setup();
    setup(result);
    await user.click(screen.getByRole('button', { name: 'Why this result?' }));
    const body = vi.mocked(sendChat).mock.calls[0][0];
    expect(Object.keys(body.context).sort()).toEqual(['factors', 'fpr_budget', 'label', 'score', 'threshold']);
    expect(body.context.factors).toEqual([{ field: 'velocity_6h', direction: 'increases', contribution: 0.42 }]);
    expect(body.prediction_id).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'Ask about my last result' })).not.toBeInTheDocument();
  });

  it('keeps a selected history result attached to follow-up questions', async () => {
    const user = userEvent.setup();
    render(<Host open={result} predictionId="hist-1" />);
    expect(screen.getByText('Needs review · Score 0.412 · Cutoff 0.301')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Why this result?' }));
    await screen.findByText(reply.reply);
    await user.type(screen.getByLabelText('Your question'), 'Which factors raised the score?{Enter}');
    expect(vi.mocked(sendChat).mock.calls.map(([request]) => request)).toEqual([
      { message: 'Why this result?', prediction_id: 'hist-1' },
      { message: 'Which factors raised the score?', prediction_id: 'hist-1' },
    ]);
  });

  it('explains when a selected screening has expired from history', async () => {
    vi.mocked(sendChat).mockRejectedValueOnce({ kind: 'unknown', status: 404 });
    const user = userEvent.setup();
    render(<Host predictionId="missing" />);
    await user.click(screen.getByRole('button', { name: 'Why this result?' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This result is no longer in session history.');
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('sends the latest history id for "Ask about my last result" and no context', async () => {
    vi.mocked(getPredictions).mockResolvedValue([{ id: 'hist-1' }]);
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Ask about my last result' }));
    await waitFor(() => expect(sendChat).toHaveBeenCalled());
    expect(vi.mocked(sendChat).mock.calls[0][0]).toEqual({ message: 'Why this result?', prediction_id: 'hist-1' });
  });

  it('says so when there is no last result', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Ask about my last result' }));
    expect(await screen.findByText(/Score an application first/i)).toBeInTheDocument();
    expect(sendChat).not.toHaveBeenCalled();
  });

  it('shows a network error and recovers with Retry', async () => {
    vi.mocked(sendChat).mockRejectedValueOnce({ kind: 'network', status: null, message: 'x', issues: [] });
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText('Your question'), 'Hello{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Check that the server is running');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('The model score ranks applications.')).toBeInTheDocument();
    expect(sendChat).toHaveBeenCalledTimes(2);
    expect(vi.mocked(sendChat).mock.calls[1][0]).toEqual({ message: 'Hello' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows 422 field messages without a Retry button', async () => {
    vi.mocked(sendChat).mockRejectedValueOnce({
      kind: 'validation', status: 422, message: 'x', issues: [{ field: 'context', message: 'threshold does not match' }],
    });
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText('Your question'), 'Hi{Enter}');
    expect(await screen.findByText(/threshold does not match/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(screen.getByText(/500 characters or fewer/)).toBeInTheDocument();
  });

  it('shows the disclaimer under each reply', async () => {
    vi.mocked(sendChat).mockResolvedValueOnce(reply);
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText('Your question'), 'Hello{Enter}');
    expect(await screen.findByText('Decision support only.')).toBeInTheDocument();
  });

  it('shows Thinking while waiting and a 503 message with Retry', async () => {
    let rejectIt;
    vi.mocked(sendChat).mockReturnValueOnce(new Promise((_, rej) => { rejectIt = rej; }));
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText('Your question'), 'Hi{Enter}');
    expect(screen.getByText('Thinking…')).toBeInTheDocument();
    rejectIt({ kind: 'model_unavailable', status: 503, message: 'x', issues: [] });
    expect(await screen.findByText(/not available right now/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
  });

  it('explains when a reply takes longer than usual', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.mocked(sendChat).mockReturnValueOnce(new Promise(() => {}));
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      setup();
      await user.type(screen.getByLabelText('Your question'), 'Hi{Enter}');
      await vi.advanceTimersByTimeAsync(3100);
      expect(screen.getByText(/taking longer than usual/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('limits a question to 500 characters and shows a counter', async () => {
    const user = userEvent.setup();
    setup();
    const box = screen.getByLabelText('Your question');
    expect(box).toHaveAttribute('maxlength', '500');
    await user.click(box);
    await user.paste('x'.repeat(520));
    expect(box.value).toHaveLength(500);
    expect(screen.getByText('500/500')).toBeInTheDocument();
  });

  it('never writes the conversation to browser storage', async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText('Your question'), 'Hello{Enter}');
    await screen.findByText('The model score ranks applications.');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

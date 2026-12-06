/** Chat panel FraudLM mode (D4, T14): mode badge, source labels, elapsed counter, Cancel, timeout. API mocked. */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CHAT_TIMEOUT_MS, sendChat } from '../../api/chat.js';
import { getPredictions } from '../../api/predictions.js';
import useChat from '../../hooks/useChat.js';
import ChatPanel from './ChatPanel.jsx';

vi.mock('../../api/chat.js', async (orig) => ({ ...(await orig()), sendChat: vi.fn() }));
vi.mock('../../api/predictions.js', () => ({ getPredictions: vi.fn() }));

const modelReply = { reply: 'The threshold is 0.301.', source: 'fraudlm', intent: 'threshold', sources: [], note: null, disclaimer: 'Decision support only.' };

/** Host that owns the chat state the way AppShell does. */
function Host({ fraudlm }) {
  const chat = useChat();
  return <ChatPanel chat={chat} result={null} fraudlm={fraudlm} />;
}

beforeEach(() => {
  vi.mocked(sendChat).mockReset().mockResolvedValue(modelReply);
  vi.mocked(getPredictions).mockReset().mockResolvedValue([]);
});

describe('Chat answer mode', () => {
  it.each([
    ['ready', 'FraudLM model', /written by the FraudLM language model/],
    ['loading', 'Model loading…', /Until it is ready, answers come from prepared text/],
    ['failed', 'Prepared answers', /could not be loaded/],
    ['off', 'Prepared answers', /built from the model card/],
  ])('shows the %s state as "%s" with an explanation', (state, label, text) => {
    render(<Host fraudlm={state} />);
    expect(screen.getByRole('status', { name: `Answer mode: ${label}` })).toHaveTextContent(label);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('labels a model reply by its source', async () => {
    const user = userEvent.setup();
    render(<Host fraudlm="ready" />);
    await user.click(screen.getByRole('button', { name: 'What is the review threshold?' }));
    expect(await screen.findByText('The threshold is 0.301.')).toBeInTheDocument();
    expect(screen.getByText('FraudLM model answer')).toBeInTheDocument();
    expect(screen.queryByText('Prepared answer')).toBeNull();
  });

  it('labels a fallback as a prepared answer and shows its note', async () => {
    vi.mocked(sendChat).mockResolvedValue({ ...modelReply, source: 'template', note: 'The language model did not answer in time.' });
    const user = userEvent.setup();
    render(<Host fraudlm="ready" />);
    await user.click(screen.getByRole('button', { name: 'Is the model fair?' }));
    expect(await screen.findByText('Prepared answer')).toBeInTheDocument();
    expect(screen.getByText('The language model did not answer in time.')).toBeInTheDocument();
  });
});

describe('Pending model reply', () => {
  it('counts elapsed seconds and explains the wait in model mode', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.mocked(sendChat).mockReturnValueOnce(new Promise(() => {}));
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<Host fraudlm="ready" />);
      await user.click(screen.getByRole('button', { name: 'Why this result?' }));
      expect(screen.getByText(/usually takes 20 to 60 seconds/)).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(5200));
      expect(screen.getByText(/^5 s$/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('says a prepared answer is coming once the 60 s model limit passes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.mocked(sendChat).mockReturnValueOnce(new Promise(() => {}));
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<Host fraudlm="ready" />);
      await user.click(screen.getByRole('button', { name: 'Why this result?' }));
      await act(() => vi.advanceTimersByTimeAsync(59200));
      expect(screen.getByText(/usually takes 20 to 60 seconds/)).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(screen.getByText(/^60 s$/)).toBeInTheDocument();
      expect(screen.getByText(/reached its time limit, so a prepared answer will be shown/)).toBeInTheDocument();
      expect(screen.queryByText(/usually takes 20 to 60 seconds/)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cancel aborts the request, frees the input and offers Ask again', async () => {
    const signals = [];
    vi.mocked(sendChat)
      .mockImplementationOnce((_body, { signal }) => { signals.push(signal); return new Promise(() => {}); })
      .mockResolvedValueOnce(modelReply);
    const user = userEvent.setup();
    render(<Host fraudlm="ready" />);
    await user.click(screen.getByRole('button', { name: 'Why this result?' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(signals[0].aborted).toBe(true);
    expect(screen.getByText('Question cancelled')).toBeInTheDocument();
    expect(screen.queryByText('Thinking…')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ask again' }));
    expect(await screen.findByText('The threshold is 0.301.')).toBeInTheDocument();
    expect(vi.mocked(sendChat).mock.calls[1][0]).toEqual({ message: 'Why this result?' });
  });
});

describe('Chat request timeout', () => {
  it('allows 120 seconds for chat only', async () => {
    const { api } = await import('../../api/client.js');
    expect(CHAT_TIMEOUT_MS).toBe(120000);
    expect(api.defaults.timeout).toBe(10000);
  });
});

describe('useChat cancel without a request', () => {
  it('does nothing when nothing is pending', async () => {
    const user = userEvent.setup();
    render(<Host fraudlm="off" />);
    await user.type(screen.getByLabelText('Your question'), 'Hello{Enter}');
    await waitFor(() => expect(screen.queryByText('Thinking…')).toBeNull());
    expect(screen.queryByText('Question cancelled')).toBeNull();
  });
});

/**
 * Body of the chat panel P2 "Ask about the tool" (K09, D4, FR009, OOS03, NFR004). Shows the
 * answer mode (FraudLM model, model loading, or template answers), suggested questions for each
 * supported intent, the conversation as a polite live log, a pending reply with elapsed seconds
 * and Cancel, error states with Retry, and the input. When a result is open on S03 its five-field
 * summary is sent as context. A selected session result is sent by history id.
 */
import { Bot, FileText, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { normalizeError } from '../../api/errors.js';
import { getPredictions } from '../../api/predictions.js';
import useSlowFlag from '../../hooks/useSlowFlag.js';
import { buildChatContext } from '../../utils/chatContext.js';
import { Badge } from '../ui/badge.jsx';
import { Button } from '../ui/button.jsx';
import { Spinner } from '../ui/spinner.jsx';
import ChatInput from './ChatInput.jsx';
import ChatMessage from './ChatMessage.jsx';

/** Suggested questions; each wording matches one supported intent of the service. */
const SUGGESTIONS = [
  'What does my score mean?',
  'Why this result?',
  'What is the review threshold?',
  'How is fraud trending?',
  'How well does the model perform?',
  'Is the model fair?',
  'Do you store my data?',
  'What does this tool not do?',
];

/** Mode badge text, icon and explanation per FraudLM state from GET /api/health. */
const MODES = {
  ready: {
    label: 'FraudLM model',
    Icon: Bot,
    text: 'Replies are written by the FraudLM language model and can take 20 to 60 seconds. You can cancel a slow reply.',
  },
  loading: {
    label: 'Model loading…',
    Icon: null,
    text: 'The FraudLM language model is starting. Until it is ready, answers come from prepared templates.',
  },
  failed: {
    label: 'Template answers',
    Icon: FileText,
    text: 'The FraudLM language model could not be loaded, so answers come from prepared templates.',
  },
  off: {
    label: 'Template answers',
    Icon: FileText,
    text: 'Answers come from prepared text built from the model card and the dataset figures.',
  },
};

/**
 * Seconds since a start time, refreshed every second while mounted.
 *
 * @param {{since: number}} props Start time in ms since the epoch.
 * @returns {JSX.Element} "12 s" in figures.
 */
function Elapsed({ since }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="font-mono tabular-nums">{Math.max(0, Math.floor((now - since) / 1000))} s</span>;
}

/**
 * @param {object} props
 * @param {ReturnType<import('../../hooks/useChat.js').default>} props.chat Conversation state.
 * @param {object|null} [props.result] The open or selected screening result.
 * @param {string|null} [props.predictionId] The selected session history result id.
 * @param {(id: string) => void} [props.onSelectPrediction] Keeps the latest history result attached for follow-ups.
 * @param {'off'|'loading'|'ready'|'failed'} [props.fraudlm] Language-model state from useHealth.
 * @returns {JSX.Element} The panel body.
 */
export default function ChatPanel({ chat, result, predictionId, onSelectPrediction, fraudlm = 'off' }) {
  const { messages, busy, startedAt, ask, retry, cancel } = chat;
  const slow = useSlowFlag(busy);
  const logRef = useRef(null);
  const [lastError, setLastError] = useState(null);
  const mode = MODES[fraudlm] ?? MODES.off;
  const modelMode = fraudlm === 'ready';

  // Keep the newest entry in view as the log grows. (The shadcn MessageScroller needs React 19;
  // this app runs React 18, so a plain scroll region does the same job.)
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  const send = (text) => {
    if (predictionId) return ask(text, { prediction_id: predictionId });
    return ask(text, result ? { context: buildChatContext(result) } : {});
  };

  /** Ask about the newest history item by id; the service reads the stored summary. */
  const askLast = async () => {
    setLastError(null);
    try {
      const items = await getPredictions({ limit: 1 });
      if (items.length === 0) {
        setLastError('There is no result in this session yet. Assess an application first.');
        return;
      }
      const id = items[0].id;
      onSelectPrediction?.(id);
      ask('Why this result?', { prediction_id: id });
    } catch (err) {
      setLastError(`Could not read the latest result. ${normalizeError(err).message}`);
    }
  };

  let waitText = 'The service is slower than usual…';
  if (modelMode) waitText = 'The model is writing a reply. This usually takes 20 to 60 seconds.';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex max-h-[60%] shrink-0 flex-col gap-3 overflow-y-auto overscroll-contain border-b px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Mode</span>
          <Badge variant={modelMode ? 'default' : 'outline'} role="status" aria-label={`Answer mode: ${mode.label}`}>
            {mode.Icon ? <mode.Icon aria-hidden /> : <Spinner aria-hidden className="size-3" />}
            {mode.label}
          </Badge>
        </div>
        <p className="text-xs text-ink-2">{mode.text}</p>
        <p className="rounded-md bg-muted px-2.5 py-2 text-xs text-ink-2">
          Answers explain how the tool and the latest result work. They support a review and do not decide
          anything about an application. Age, income and employment status are not model inputs and are never given as reasons.
        </p>
        {(result || predictionId) && (
          <div className="rounded-lg border bg-accent px-3 py-2.5 text-xs text-accent-foreground">
            <p className="font-semibold">Discussing a screening result</p>
            {result && (
              <p className="mt-0.5 text-ink-2">
                {result.label} · Score {result.score.toFixed(3)} · Cutoff {result.threshold.toFixed(3)}
              </p>
            )}
          </div>
        )}
        {/* tabIndex: on phones this list scrolls, and while a reply is pending every button is
            disabled, so the region itself must take focus to stay scrollable by keyboard. */}
        <div role="group" aria-label="Suggested questions" tabIndex={0} className="flex max-h-28 shrink-0 flex-wrap gap-1.5 overflow-y-auto rounded-sm sm:max-h-none">
          {SUGGESTIONS.map((q) => (
            <Button
              key={q}
              variant={(result || predictionId) && q === 'Why this result?' ? 'secondary' : 'outline'}
              size="xs"
              className="rounded-full font-normal"
              onClick={() => send(q)}
              disabled={busy}
            >
              {q}
            </Button>
          ))}
          {!result && !predictionId && (
            <Button variant="outline" size="xs" className="border-primary font-normal text-primary" onClick={askLast} disabled={busy}>
              Ask about my last result
            </Button>
          )}
        </div>
        {lastError && <p role="status" className="text-ui text-error-fg">{lastError}</p>}
      </div>
      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        tabIndex={0}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain bg-background px-4 py-4"
      >
        {messages.length === 0 && (
          <p className="text-ui text-muted-foreground">No questions yet. Pick one above or type your own.</p>
        )}
        {messages.map((m) => <ChatMessage key={m.id} message={m} onRetry={retry} disabled={busy} />)}
        {busy && (
          <div className="flex flex-col gap-1.5 rounded-md border border-dashed px-3 py-2">
            <p className="flex items-center gap-2 text-ui">
              <Spinner className="text-muted-foreground" />
              <span>Thinking…</span>
              {startedAt && <span className="text-muted-foreground"><Elapsed since={startedAt} /></span>}
              <Button variant="ghost" size="xs" className="ml-auto" onClick={cancel}>
                <X data-icon="inline-start" aria-hidden />
                Cancel
              </Button>
            </p>
            {(slow || modelMode) && (
              <p className="text-xs text-muted-foreground">{modelMode ? waitText : `Still working. ${waitText}`}</p>
            )}
          </div>
        )}
      </div>
      <ChatInput onSend={send} disabled={busy} />
    </div>
  );
}

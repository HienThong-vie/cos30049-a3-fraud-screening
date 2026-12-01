/**
 * The assistant conversation (K09, T16, D4, FR009, OOS03, NFR004). One component, three layouts:
 * - `page`: the Assistant page. Topic cards before the first question, then a long reading
 *   column with the composer pinned to the bottom of the window.
 * - `drawer`: the side drawer opened from any page with the Ask bar or the "/" key.
 * - `inline`: beside a result, with questions about that result.
 * Every layout shows the answer mode (FraudLM model, model loading, or prepared answers), the
 * suggested questions, the conversation as a polite live log, a pending reply with elapsed
 * seconds and Cancel, errors with Retry, and the composer. When a result is given, its
 * five-field summary is sent as context; otherwise "Ask about my last result" sends the latest
 * history id. Form values are never sent. The composer also takes one attached file (T18): while
 * it uploads the log shows the percentage, then "Reading and scoring the file", with Cancel, and
 * the answer is a file analysis card.
 */
import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import { normalizeError } from '../../api/errors.js';
import { getPredictions } from '../../api/predictions.js';
import useSlowFlag from '../../hooks/useSlowFlag.js';
import { buildChatContext } from '../../utils/chatContext.js';
import { ArrowUpRight, Bot, FileText, X } from '../icons.js';
import LabelBadge from '../LabelBadge.jsx';
import { Button } from '../ui/button.jsx';
import { Spinner } from '../ui/spinner.jsx';
import ChatInput from './ChatInput.jsx';
import ChatMessage, { AssistantMark } from './ChatMessage.jsx';

/**
 * Suggested questions by topic. Each wording matches one intent the service answers; the
 * "Fraud in general" ones go to the FraudLM model, so they are offered only when it is ready.
 */
const TOPICS = [
  { id: 'result', title: 'A result', questions: ['Why this result?', 'What does my score mean?'] },
  { id: 'model', title: 'The model', questions: ['What is the review threshold?', 'How well does the model perform?', 'Is the model fair?'] },
  { id: 'data', title: 'Data and privacy', questions: ['How is fraud trending?', 'Do you store my data?', 'What does this tool not do?'] },
  { id: 'general', title: 'Fraud in general', questions: ['What is account takeover fraud?', 'What is a money mule account?'], modelOnly: true },
];

/** The questions offered beside a result, most useful first. */
const RESULT_QUESTIONS = ['Why this result?', 'What does my score mean?', 'What is the review threshold?', 'How well does the model perform?'];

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
    text: 'The FraudLM language model is starting. Until it is ready, answers come from prepared text.',
  },
  failed: {
    label: 'Prepared answers',
    Icon: FileText,
    text: 'The FraudLM language model could not be loaded, so answers come from prepared text.',
  },
  off: {
    label: 'Prepared answers',
    Icon: FileText,
    text: 'Answers come from prepared text built from the model card and the dataset figures. They arrive at once.',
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
 * Answer-mode badge with its one-line explanation.
 *
 * @param {{fraudlm: string, compact?: boolean}} props FraudLM state; compact hides the text.
 * @returns {JSX.Element} The badge and text.
 */
export function ModeLine({ fraudlm, compact = false }) {
  const mode = MODES[fraudlm] ?? MODES.off;
  const modelMode = fraudlm === 'ready';
  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Answer mode
        <span
          role="status"
          aria-label={`Answer mode: ${mode.label}`}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium',
            modelMode ? 'border-foreground bg-foreground text-background' : 'border-line-strong bg-card text-ink-2',
          )}
        >
          {mode.Icon ? <mode.Icon aria-hidden className="size-3.5" /> : <Spinner aria-hidden className="size-3" />}
          {mode.label}
        </span>
      </p>
      {!compact && <p className="text-xs text-muted-foreground">{mode.text}</p>}
    </div>
  );
}

/**
 * Shows which result the answers use, with a way to stop using it.
 *
 * @param {{result: object, onClear?: () => void}} props The result and an optional clear handler.
 * @returns {JSX.Element} The chip.
 */
function ResultChip({ result, onClear }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-line-strong px-3 py-2 text-xs text-ink-2">
      <span>Answers use this result:</span>
      <LabelBadge label={result.label} />
      <span className="font-mono">score {Number(result.score).toFixed(3)}</span>
      {onClear && (
        <Button variant="ghost" size="xs" className="ml-auto" onClick={onClear}>
          <X data-icon="inline-start" aria-hidden />
          Stop using it
        </Button>
      )}
    </div>
  );
}

/**
 * @param {object} props
 * @param {ReturnType<import('../../hooks/useChat.js').default>} props.chat Conversation state.
 * @param {object|null} props.result The result the answers should use, or null.
 * @param {'off'|'loading'|'ready'|'failed'} [props.fraudlm] Language-model state from useHealth.
 * @param {'page'|'drawer'|'inline'} [props.variant] Layout; see the module comment.
 * @param {() => void} [props.onClearResult] Lets the analyst drop the result as context.
 * @returns {JSX.Element} The conversation.
 */
export default function ChatPanel({ chat, result, fraudlm = 'off', variant = 'drawer', onClearResult }) {
  const { messages, busy, startedAt, upload, ask, analyze, retry, cancel } = chat;
  const slow = useSlowFlag(busy);
  const logRef = useRef(null);
  const composerRef = useRef(null);
  const endRef = useRef(null);
  const [lastError, setLastError] = useState(null);
  const context = buildChatContext(result);
  const modelMode = fraudlm === 'ready';
  const started = messages.length > 0 || busy;
  const isPage = variant === 'page';
  const isInline = variant === 'inline';

  // Keep the newest entry in view as the log grows. The page layout scrolls the window; the
  // others scroll their own region. (The shadcn MessageScroller needs React 19; this app runs 18.)
  useEffect(() => {
    if (isPage) {
      if (messages.length || busy) endRef.current?.scrollIntoView?.({ block: 'end' });
      return;
    }
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy, isPage]);

  /** Ask a question, attaching the result's summary when there is one. */
  const send = (text, file) => {
    if (file) return analyze(file, text, { fprBudget: context?.fpr_budget ?? 0.05 });
    return ask(text, context ? { context } : {});
  };

  /** Open the composer's file picker (used by "Attach another file"). */
  const attachAnother = () => composerRef.current?.querySelector('input[type="file"]')?.click();

  /** Ask about the newest history item by id; the service reads the stored summary. */
  const askLast = async () => {
    setLastError(null);
    try {
      const items = await getPredictions({ limit: 1 });
      if (items.length === 0) {
        setLastError('There is no result in this session yet. Check an application first.');
        return;
      }
      ask('Why this result?', { prediction_id: items[0].id });
    } catch (err) {
      setLastError(`Could not read the latest result. ${normalizeError(err).message}`);
    }
  };

  const topics = TOPICS.filter((t) => !t.modelOnly || modelMode);
  const flat = isInline ? RESULT_QUESTIONS : topics.flatMap((t) => t.questions);
  const lastResultButton = !result && !isInline && (
    <Button variant="outline" size="sm" className="border-foreground font-normal" onClick={askLast} disabled={busy}>
      Ask about my last result
    </Button>
  );

  // Before the first question the page shows topic cards; afterwards, and in the smaller
  // layouts, the same questions are compact chips so the conversation keeps the space.
  let suggestions;
  if (isPage && !started) {
    suggestions = (
      <div role="group" aria-label="Suggested questions" className="grid gap-3 sm:grid-cols-2">
        {topics.map((t, i) => (
          <div key={t.id} className="animate-rise flex flex-col rounded-xl border bg-card p-2" style={{ '--i': i }}>
            <h2 className="type-eyebrow px-3 pt-2 pb-1 text-muted-foreground">{t.title}</h2>
            {t.questions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => send(q)}
                disabled={busy}
                className="group flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-[0.9375rem] transition-colors hover:bg-background disabled:opacity-50"
              >
                {q}
                <ArrowUpRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            ))}
          </div>
        ))}
      </div>
    );
  } else {
    suggestions = (
      // tabIndex: when this row scrolls sideways and every button is disabled during a reply,
      // the region itself must take focus to stay scrollable by keyboard.
      <div
        role="group"
        aria-label="Suggested questions"
        tabIndex={0}
        className={cn(
          'flex gap-1.5 rounded-sm',
          // The drawer keeps one scrolling row once a conversation starts; elsewhere chips wrap.
          started && variant === 'drawer' ? 'overflow-x-auto pb-1 [scrollbar-width:thin]' : 'flex-wrap',
        )}
      >
        {flat.map((q) => (
          <Button
            key={q}
            variant="outline"
            size="sm"
            className="h-8 shrink-0 rounded-full font-normal text-ink-2"
            onClick={() => send(q)}
            disabled={busy}
          >
            {q}
          </Button>
        ))}
      </div>
    );
  }

  const pending = busy && (
    <div className="animate-entry-in flex gap-3">
      <AssistantMark />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-1">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ui">
          <span className="flex items-center gap-1" aria-hidden>
            {[0, 1, 2].map((d) => (
              <span key={d} className="animate-typing size-1.5 rounded-full bg-foreground" style={{ animationDelay: `${d * 160}ms` }} />
            ))}
          </span>
          <span>{upload ? (upload.phase === 'uploading' ? 'Uploading file' : 'Reading and scoring the file…') : 'Thinking…'}</span>
          {upload?.phase === 'uploading' && <span aria-hidden className="font-mono tabular-nums">{upload.percent}%</span>}
          {startedAt && <span className="text-muted-foreground"><Elapsed since={startedAt} /></span>}
          <Button variant="ghost" size="xs" className="ml-auto" onClick={cancel}>
            <X data-icon="inline-start" aria-hidden />
            Cancel
          </Button>
        </p>
        {upload && (
          <>
            <span
              role="progressbar"
              aria-label="Upload progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={upload.phase === 'uploading' ? upload.percent : 100}
              className="block h-1 w-full max-w-xs overflow-hidden rounded-full bg-line-strong"
            >
              <span className="block h-full bg-foreground transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${upload.phase === 'uploading' ? upload.percent : 100}%` }} />
            </span>
            {/* Why: a separate status that changes only twice, so a screen reader is not flooded by every percent. */}
            <span role="status" className="sr-only">{upload.phase === 'uploading' ? 'Uploading the file' : 'Reading and scoring the file'}</span>
          </>
        )}
        {!upload && (slow || modelMode) && (
          <p className="text-xs text-muted-foreground">
            {modelMode
              ? 'The model is writing a reply. This usually takes 20 to 60 seconds.'
              : 'Still working. The service is slower than usual…'}
          </p>
        )}
      </div>
    </div>
  );

  const log = (
    <div
      ref={logRef}
      role="log"
      aria-live="polite"
      aria-label="Conversation"
      tabIndex={0}
      className={cn(
        'flex flex-col gap-6 rounded-sm',
        isPage ? 'py-2' : 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5',
        isInline && 'max-h-[26rem] min-h-28 px-0',
      )}
    >
      {!started && !isPage && (
        <p className="text-ui text-muted-foreground">
          {isInline ? 'Pick a question above or type your own.' : 'No questions yet. Pick one above or type your own.'}
        </p>
      )}
      {/* Each entry rises in once when it is added (T17); re-renders do not replay it. */}
      {messages.map((m) => (
        <div key={m.id} className="animate-entry-in">
          <ChatMessage message={m} onRetry={retry} disabled={busy} onAsk={ask} onAttachAnother={attachAnother} />
        </div>
      ))}
      {pending}
      <div ref={endRef} aria-hidden />
    </div>
  );

  const composer = (
    <div ref={composerRef}>
    <ChatInput
      id={isInline ? 'result-question' : undefined}
      onSend={send}
      disabled={busy}
      autoFocus={!isInline}
      placeholder={isInline ? 'Ask anything about this result' : undefined}
    />
    </div>
  );

  if (isPage) {
    return (
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-4">
          {result && <ResultChip result={result} onClear={onClearResult} />}
          {suggestions}
          {lastResultButton && <div>{lastResultButton}</div>}
          {lastError && <p role="status" className="text-ui text-error-fg">{lastError}</p>}
        </div>
        {log}
        {/* Once a conversation starts, the composer stays at the bottom of the window while it scrolls. */}
        <div className={cn('z-10 -mx-2 rounded-2xl bg-background/95 px-2 pt-2 pb-3 backdrop-blur', started && 'sticky bottom-[calc(var(--bottomnav-h)+0.5rem)] md:bottom-0')}>
          {composer}
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex min-h-0 flex-col', !isInline && 'h-full')}>
      <div className={cn('flex flex-col gap-3', isInline ? 'pb-4' : 'border-b px-5 py-4')}>
        {!isInline && <ModeLine fraudlm={fraudlm} />}
        {result && !isInline && <ResultChip result={result} onClear={onClearResult} />}
        {suggestions}
        {lastResultButton && <div>{lastResultButton}</div>}
        {lastError && <p role="status" className="text-ui text-error-fg">{lastError}</p>}
      </div>
      {log}
      <div className={cn(isInline ? 'pt-4' : 'border-t bg-card px-4 py-3')}>{composer}</div>
    </div>
  );
}

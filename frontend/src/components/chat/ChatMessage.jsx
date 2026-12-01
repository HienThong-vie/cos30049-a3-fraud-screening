/**
 * One entry in the assistant conversation (K09, T16, NFR005): the analyst's question in a warm
 * bubble on the right, an answer as plain document text on the left with its source ("Prepared
 * answer" or "FraudLM model answer"), note and disclaimer, an error with Retry, or a cancelled
 * question with "Ask again". Text is rendered as plain text, never HTML.
 */
import { Bot, FileText, RotateCw } from '../icons.js';
import { Button } from '../ui/button.jsx';

/** Safe copy per normalised error kind. */
const ERROR_COPY = {
  network: 'The service could not be reached. Check that it is running, then try again.',
  timeout: 'No answer within two minutes. Try again, or ask a shorter question.',
  model_unavailable: 'The answer service is not available right now. Try again shortly.',
  server: 'The service had an unexpected problem. Try again.',
  unknown: 'The question did not go through. Try again.',
};

/** Label and icon per reply source. Unknown sources are shown as prepared answers. */
const SOURCE = {
  fraudlm: { label: 'FraudLM model answer', Icon: Bot },
  template: { label: 'Prepared answer', Icon: FileText },
};

/**
 * Small round mark in front of every assistant entry, so answers are easy to spot in a long log.
 *
 * @returns {JSX.Element} The mark (decorative).
 */
export function AssistantMark() {
  return (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
      <Bot className="size-3.5" weight="fill" />
    </span>
  );
}

/**
 * @param {object} props
 * @param {object} props.message A message from useChat.
 * @param {(id: string) => void} props.onRetry Resends a failed or cancelled question.
 * @param {boolean} props.disabled True while another request runs.
 * @returns {JSX.Element} The entry.
 */
export default function ChatMessage({ message, onRetry, disabled }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="flex max-w-[85%] flex-col items-end gap-1">
          <p className="sr-only">You</p>
          <p className="rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[0.9375rem] leading-6 whitespace-pre-wrap text-foreground">
            {message.text}
          </p>
        </div>
      </div>
    );
  }

  if (message.role === 'cancelled') {
    return (
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span aria-hidden className="h-px flex-1 bg-border" />
        Question cancelled
        <Button variant="link" size="sm" className="h-auto text-xs" disabled={disabled} onClick={() => onRetry(message.id)}>
          Ask again
        </Button>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>
    );
  }

  if (message.role === 'error') {
    const { error } = message;
    const issues = error.kind === 'validation' ? error.issues : [];
    return (
      <div className="flex gap-3">
        <AssistantMark />
        <div role="alert" className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg border border-error-border bg-error-bg px-4 py-3 text-ui text-error-fg">
          <p className="font-semibold">{error.kind === 'validation' ? 'The question was not accepted' : 'No answer received'}</p>
          {issues.length > 0 ? (
            <ul className="list-disc pl-4">
              {issues.map((i) => <li key={`${i.field}-${i.message}`}>{i.field ? `${i.field}: ` : ''}{i.message}</li>)}
            </ul>
          ) : (
            <p>{ERROR_COPY[error.kind] ?? ERROR_COPY.unknown}</p>
          )}
          {error.kind === 'validation' && (
            <p>Shorten or reword the question (500 characters at most, plain text) and send it again.</p>
          )}
          {/* Why: a rejected question fails again unchanged, so only transient errors offer Retry. */}
          {error.kind !== 'validation' && (
            <Button variant="outline" size="xs" className="mt-1 self-start" disabled={disabled} onClick={() => onRetry(message.id)}>
              <RotateCw data-icon="inline-start" aria-hidden />
              Retry
            </Button>
          )}
        </div>
      </div>
    );
  }

  const { label, Icon } = SOURCE[message.source] ?? SOURCE.template;
  return (
    <div className="flex gap-3">
      <AssistantMark />
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Assistant</span>
          <span className="inline-flex items-center gap-1">
            <Icon aria-hidden className="size-3.5" />
            {label}
          </span>
        </p>
        <p className="text-[0.9375rem] leading-7 whitespace-pre-wrap text-foreground">{message.text}</p>
        {(message.note || message.disclaimer) && (
          <div className="flex flex-col gap-0.5 border-l-2 border-line-strong pl-3 text-xs text-muted-foreground">
            {message.note && <p>{message.note}</p>}
            {message.disclaimer && <p>{message.disclaimer}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

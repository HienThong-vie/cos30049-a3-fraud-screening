/**
 * One entry in the assistant conversation (K09, T16, NFR005): the analyst's question in a warm
 * bubble on the right, an answer as plain document text on the left with its source ("Prepared
 * answer" or "FraudLM model answer"), note and disclaimer, an error with Retry, or a cancelled
 * question with "Ask again", a user message with its attached file (T18), or a file analysis card.
 * Text is rendered as plain text, never HTML.
 */
import { formatBytes } from '../../utils/fileTypes.js';
import { Bot, FileText, RotateCw } from '../icons.js';
import { Button } from '../ui/button.jsx';
import FileAnalysisCard from './FileAnalysisCard.jsx';
import FileTypeIcon from './file/FileTypeIcon.jsx';

/** Safe copy per normalised error kind. */
const ERROR_COPY = {
  network: 'Check that the server is running, then try again.',
  timeout: 'The reply took too long. Try again or ask a shorter question.',
  model_unavailable: 'The answer service is not available right now. Try again shortly.',
  server: 'The service had an unexpected problem. Try again.',
  unknown: 'Couldn’t send your question. Try again.',
  file_too_large: 'The file is larger than the service accepts. Attach a smaller file, or try again.',
  unsupported_file: 'The service cannot read this type of file. Attach a PDF, CSV, Excel, Word, text, JSON or PowerPoint file.',
  file_unreadable: 'The file could not be read. Check that it is not empty, encrypted or damaged, then try again.',
};

/** Label and icon per reply source. Unknown sources are shown as prepared answers. */
const SOURCE = {
  fraudlm: { label: 'FraudLM model answer', Icon: Bot },
  template: { label: 'Prepared answer', Icon: FileText },
};

const messageTime = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });

/** Round decorative mark in front of every assistant entry, so answers stand out in a long log. */
export function AssistantMark() {
  return (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
      <Bot className="size-3.5" weight="fill" />
    </span>
  );
}

/**
 * One log entry for a useChat message. `onRetry(id)` resends a failed or cancelled question;
 * `onAsk` and `onAttachAnother` serve the file analysis card.
 */
export default function ChatMessage({ message, onRetry, disabled, onAsk, onAttachAnother }) {
  if (message.role === 'file-analysis') {
    return (
      <div className="flex gap-3">
        <AssistantMark />
        <FileAnalysisCard analysis={message.analysis} onAsk={onAsk} onAttachAnother={onAttachAnother} disabled={disabled} />
      </div>
    );
  }

  if (message.role === 'user') {
    const sentAt = message.sentAt == null ? null : new Date(message.sentAt);
    return (
      <div className="flex justify-end">
        <div className="flex max-w-[85%] flex-col items-end gap-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>You</span>
            {sentAt && <time dateTime={sentAt.toISOString()} className="tabular-nums">{messageTime.format(sentAt)}</time>}
          </div>
          {message.attachment && (
            <p className="flex max-w-full items-center gap-2 rounded-xl border bg-card px-3 py-1.5 text-xs">
              <FileTypeIcon name={message.attachment.name} className="size-4 shrink-0" />
              <span className="truncate font-medium">{message.attachment.name}</span>
              <span className="font-mono text-muted-foreground">{formatBytes(message.attachment.size)}</span>
            </p>
          )}
          {message.text && (
            <p className="rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[0.9375rem] leading-6 whitespace-pre-wrap text-foreground">
              {message.text}
            </p>
          )}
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
    const isFile = message.request?.kind === 'file';
    const resultExpired = error.status === 404 && Boolean(message.request?.prediction_id);
    let errorText = ERROR_COPY[error.kind] ?? ERROR_COPY.unknown;
    if (isFile && error.kind === 'timeout') errorText = 'The file took too long to process. Try a smaller file.';
    if (isFile && error.kind === 'file_unreadable') errorText = error.message;
    if (resultExpired) errorText = 'This result is no longer in session history. Open History to choose a result.';
    return (
      <div className="flex gap-3">
        <AssistantMark />
        <div role="alert" className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg border border-error-border bg-error-bg px-4 py-3 text-ui text-error-fg">
          <p className="font-semibold">{isFile ? 'The file was not analysed' : error.kind === 'validation' ? 'The question was not accepted' : 'No answer received'}</p>
          {issues.length > 0 ? (
            <ul className="list-disc pl-4">
              {issues.map((i) => <li key={`${i.field}-${i.message}`}>{i.field ? `${i.field}: ` : ''}{i.message}</li>)}
            </ul>
          ) : (
            <p>{errorText}</p>
          )}
          {error.kind === 'validation' && !isFile && (
            <p>Use plain text and keep your question to 500 characters or fewer.</p>
          )}
          {/* Why: a rejected question fails again unchanged, so only transient errors offer Retry. */}
          {!resultExpired && (error.kind !== 'validation' || isFile) && (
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

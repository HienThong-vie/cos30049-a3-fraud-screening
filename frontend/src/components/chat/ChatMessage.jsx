/**
 * One entry in the chat log (K09, D4, NFR005): the analyst's question, an answer labelled by its
 * source ("Template answer" or "FraudLM model answer") with its note and disclaimer, an error
 * with Retry, or a cancelled question with "Ask again". Text is rendered as plain text, never HTML.
 */
import { Bot, FileText, RotateCw } from 'lucide-react';

import { Badge } from '../ui/badge.jsx';
import { Bubble, BubbleContent } from '../ui/bubble.jsx';
import { Button } from '../ui/button.jsx';
import { Marker, MarkerContent } from '../ui/marker.jsx';
import { Message, MessageContent, MessageFooter, MessageHeader } from '../ui/message.jsx';

/** Safe copy per normalised error kind. */
const ERROR_COPY = {
  network: 'The service could not be reached. Check that it is running, then try again.',
  timeout: 'No answer within two minutes. Try again, or ask a shorter question.',
  model_unavailable: 'The answer service is not available right now. Try again shortly.',
  server: 'The service had an unexpected problem. Try again.',
  unknown: 'The question did not go through. Try again.',
};

/** Label and icon per reply source. Unknown sources are shown as template answers. */
const SOURCE = {
  fraudlm: { label: 'FraudLM model answer', Icon: Bot },
  template: { label: 'Template answer', Icon: FileText },
};

const messageTime = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });

/**
 * @param {object} props
 * @param {object} props.message A message from useChat.
 * @param {(id: string) => void} props.onRetry Resends a failed or cancelled question.
 * @param {boolean} props.disabled True while another request runs.
 * @returns {JSX.Element} The entry.
 */
export default function ChatMessage({ message, onRetry, disabled }) {
  if (message.role === 'user') {
    const sentAt = message.sentAt == null ? null : new Date(message.sentAt);
    return (
      <Message align="end">
        <MessageContent>
          <MessageHeader className="gap-2">
            <span>You</span>
            {sentAt && (
              <time dateTime={sentAt.toISOString()} className="font-normal tabular-nums">
                {messageTime.format(sentAt)}
              </time>
            )}
          </MessageHeader>
          <Bubble variant="tinted" align="end">
            <BubbleContent className="whitespace-pre-wrap">{message.text}</BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    );
  }

  if (message.role === 'cancelled') {
    return (
      <Marker variant="separator" className="text-xs">
        <MarkerContent className="flex items-center gap-2">
          Question cancelled
          <Button variant="link" size="sm" className="h-auto text-xs" disabled={disabled} onClick={() => onRetry(message.id)}>
            Ask again
          </Button>
        </MarkerContent>
      </Marker>
    );
  }

  if (message.role === 'error') {
    const { error } = message;
    const issues = error.kind === 'validation' ? error.issues : [];
    const resultExpired = error.status === 404 && message.request?.prediction_id;
    return (
      <Message align="start">
        <MessageContent>
          <Bubble variant="destructive" className="max-w-full">
            <BubbleContent role="alert" className="flex flex-col gap-1">
              <p className="font-semibold">{error.kind === 'validation' ? 'The question was not accepted' : 'No answer received'}</p>
              {issues.length > 0 ? (
                <ul className="list-disc pl-4">
                  {issues.map((i) => <li key={`${i.field}-${i.message}`}>{i.field ? `${i.field}: ` : ''}{i.message}</li>)}
                </ul>
              ) : (
                <p>{resultExpired
                  ? 'This result is no longer in session history. Open History to choose a result.'
                  : ERROR_COPY[error.kind] ?? ERROR_COPY.unknown}
                </p>
              )}
              {error.kind === 'validation' && (
                <p>Shorten or reword the question (500 characters at most, plain text) and send it again.</p>
              )}
              {error.kind !== 'validation' && !resultExpired && (
                <Button variant="outline" size="xs" className="mt-1 self-start" disabled={disabled} onClick={() => onRetry(message.id)}>
                  <RotateCw data-icon="inline-start" aria-hidden />
                  Retry
                </Button>
              )}
            </BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    );
  }

  const { label, Icon } = SOURCE[message.source] ?? SOURCE.template;
  return (
    <Message align="start">
      <MessageContent>
        <MessageHeader className="gap-2">
          Screening help
          <Badge variant="outline" className="font-normal">
            <Icon aria-hidden />
            {label}
          </Badge>
        </MessageHeader>
        <Bubble variant="outline" className="max-w-full">
          <BubbleContent className="whitespace-pre-wrap">{message.text}</BubbleContent>
        </Bubble>
        {(message.note || message.disclaimer) && (
          <MessageFooter className="flex-col items-start gap-0.5 font-normal">
            {message.note && <p>{message.note}</p>}
            {message.disclaimer && <p>{message.disclaimer}</p>}
          </MessageFooter>
        )}
      </MessageContent>
    </Message>
  );
}

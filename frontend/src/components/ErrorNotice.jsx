/**
 * Inline notice for a failed request with a recovery action (FR010, NFR007). The text is
 * chosen from the normalised error kind, so no stack trace or raw body is ever shown.
 */
import { CircleAlert, RotateCw } from 'lucide-react';

import { Alert, AlertAction, AlertDescription, AlertTitle } from './ui/alert.jsx';
import { Button } from './ui/button.jsx';

/** Copy per error kind: title and what the user can do. */
const COPY = {
  network: ['Service not reachable', 'Check that the server is running, then try again.'],
  timeout: ['The service is slow to answer', 'Try again in a moment.'],
  model_unavailable: ['Model not available', 'Try again once the scoring model has loaded.'],
  server: ['Server error', 'Try again. If it keeps failing, tell the team.'],
  unknown: ['Request failed', 'Try again.'],
};

/**
 * @param {object} props
 * @param {import('../api/errors.js').UiError} props.error Normalised error.
 * @param {string} [props.what] What was being done, e.g. "load the form".
 * @param {() => void} [props.onRetry] Retry action; the button is hidden when absent.
 * @param {string} [props.note] Extra sentence, e.g. "Your entries are kept."
 * @param {string} [props.className] Layout classes from the caller.
 * @param {string} [props.role] ARIA role; "alert" announces it at once, "note" suits static examples.
 * @returns {JSX.Element} The notice.
 */
export default function ErrorNotice({ error, what, onRetry, note, className, role = 'alert' }) {
  const [title, body] = COPY[error.kind] ?? COPY.unknown;
  return (
    <Alert variant="destructive" role={role} className={className}>
      <CircleAlert aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{what ? `Could not ${what}. ` : ''}{body} {note}</p>
      </AlertDescription>
      {onRetry && (
        <AlertAction>
          {/* Why: a page can show several notices; the name says which action is retried (P03-D2). */}
          <Button variant="outline" size="sm" onClick={onRetry} aria-label={what ? `Retry: ${what}` : 'Retry'}>
            <RotateCw data-icon="inline-start" aria-hidden />
            Retry
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
}

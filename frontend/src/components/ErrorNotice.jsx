/**
 * Inline notice for a failed request with a recovery action (FR010, NFR007). The text is
 * chosen from the normalised error kind, so no stack trace or raw body is ever shown.
 */
import { ErrorOutlineOutlined as ErrorOutlineIcon } from '@mui/icons-material';
import { Alert, AlertTitle, Button } from '@mui/material';

/** Copy per error kind: title and what the user can do. */
const COPY = {
  network: ['Service not reachable', 'Check that the service is running, then try again.'],
  timeout: ['The service is slow to answer', 'The request timed out. Try again in a moment.'],
  model_unavailable: ['Model not available', 'The scoring model is not loaded. Try again shortly.'],
  server: ['Something went wrong on the service', 'Try again. If it keeps failing, tell the team.'],
  unknown: ['The request did not complete', 'Try again.'],
};

/**
 * @param {object} props
 * @param {import('../api/errors.js').UiError} props.error Normalised error.
 * @param {string} [props.what] What was being done, e.g. "load the form".
 * @param {() => void} [props.onRetry] Retry action; the button is hidden when absent.
 * @param {string} [props.note] Extra sentence, e.g. "Your entries are kept."
 * @returns {JSX.Element} The notice.
 */
export default function ErrorNotice({ error, what, onRetry, note }) {
  const [title, body] = COPY[error.kind] ?? COPY.unknown;
  return (
    <Alert
      severity="error"
      icon={<ErrorOutlineIcon />}
      role="alert"
      action={onRetry && (
        // Why: a page can show several notices; the name says which action is retried (P03-D2).
        <Button color="inherit" size="small" onClick={onRetry} aria-label={what ? `Retry: ${what}` : 'Retry'}>Retry</Button>
      )}
      sx={{ alignItems: 'flex-start' }}
    >
      <AlertTitle>{title}</AlertTitle>
      {what ? `Could not ${what}. ` : ''}
      {body} {note}
    </Alert>
  );
}

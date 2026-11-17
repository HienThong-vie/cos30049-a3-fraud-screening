/**
 * One bubble in the chat log (K09, NFR005): the analyst's question, an assistant answer with a
 * "Template answer" tag and optional note, or an error with Retry. Text is rendered as plain
 * text, never HTML.
 */
import { Box, Button, Chip, Typography } from '@mui/material';

import { T } from '../../theme/tokens.js';

/** Safe copy per normalised error kind. */
const ERROR_COPY = {
  network: 'The service could not be reached. Check that it is running, then try again.',
  timeout: 'The service took too long to answer. Try again in a moment.',
  model_unavailable: 'The answer service is not available right now. Try again shortly.',
  server: 'The service had an unexpected problem. Try again.',
  unknown: 'The question did not go through. Try again.',
};

/**
 * @param {object} props
 * @param {object} props.message A message from useChat.
 * @param {(id: string) => void} props.onRetry Resends a failed question.
 * @param {boolean} props.disabled True while another request runs.
 * @returns {JSX.Element} The bubble.
 */
export default function ChatMessage({ message, onRetry, disabled }) {
  if (message.role === 'user') {
    return (
      <Box sx={{ alignSelf: 'flex-end', maxWidth: '88%', bgcolor: T.primaryTint, borderRadius: 2, px: 1.5, py: 1 }}>
        <Typography variant="caption" sx={{ color: T.ink3, display: 'block' }}>You</Typography>
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{message.text}</Typography>
      </Box>
    );
  }
  if (message.role === 'error') {
    const { error } = message;
    const issues = error.kind === 'validation' ? error.issues : [];
    return (
      <Box role="alert" sx={{ maxWidth: '100%', bgcolor: T.error.bg, border: `1px solid ${T.error.border}`, borderRadius: 2, px: 1.5, py: 1 }}>
        <Typography variant="body2" sx={{ color: T.error.fg, fontWeight: 600 }}>
          {error.kind === 'validation' ? 'The question was not accepted' : 'No answer received'}
        </Typography>
        {issues.length > 0 ? (
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {issues.map((i) => (
              <Typography key={`${i.field}-${i.message}`} component="li" variant="body2" sx={{ color: T.error.fg }}>
                {i.field ? `${i.field}: ` : ''}{i.message}
              </Typography>
            ))}
          </Box>
        ) : (
          <Typography variant="body2" sx={{ color: T.error.fg }}>{ERROR_COPY[error.kind] ?? ERROR_COPY.unknown}</Typography>
        )}
        {error.kind === 'validation' && (
          <Typography variant="body2" sx={{ color: T.error.fg, mt: 0.5 }}>
            Shorten or reword the question (500 characters at most, plain text) and send it again.
          </Typography>
        )}
        {/* Why: a rejected question fails again unchanged, so only transient errors offer Retry. */}
        {error.kind !== 'validation' && (
          <Button size="small" color="inherit" sx={{ mt: 0.5, color: T.error.fg }} disabled={disabled} onClick={() => onRetry(message.id)}>
            Retry
          </Button>
        )}
      </Box>
    );
  }
  const template = message.source === 'template';
  return (
    <Box sx={{ alignSelf: 'flex-start', maxWidth: '96%', bgcolor: T.surface, border: `1px solid ${T.line}`, borderRadius: 2, px: 1.5, py: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5, flexWrap: 'wrap' }}>
        <Typography variant="caption" sx={{ color: T.ink3 }}>Screening help</Typography>
        <Chip size="small" variant="outlined" label={template ? 'Template answer' : 'Language model answer'} />
      </Box>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{message.text}</Typography>
      {message.disclaimer && (
        <Typography variant="caption" sx={{ color: T.ink3, display: 'block', mt: 0.5 }}>{message.disclaimer}</Typography>
      )}
      {message.note && (
        <Typography variant="caption" sx={{ color: T.ink3, display: 'block', mt: 0.5 }}>{message.note}</Typography>
      )}
    </Box>
  );
}

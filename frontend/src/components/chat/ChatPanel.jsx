/**
 * Body of the optional chat drawer P2 "Ask about the tool" (K09, FR009, OOS03, NFR004).
 * Shows the conversation as a polite live log, suggested-question chips for each supported
 * intent, loading and error states, and the input. When a result is open on S03 its five-field
 * summary is sent as context; otherwise "Ask about my last result" sends the latest history id.
 */
import { Box, Chip, Typography } from '@mui/material';
import { useEffect, useRef, useState } from 'react';

import { normalizeError } from '../../api/errors.js';
import { getPredictions } from '../../api/predictions.js';
import useSlowFlag from '../../hooks/useSlowFlag.js';
import { T } from '../../theme/tokens.js';
import { buildChatContext } from '../../utils/chatContext.js';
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

/**
 * @param {object} props
 * @param {ReturnType<import('../../hooks/useChat.js').default>} props.chat Conversation state.
 * @param {object|null} props.result The result open on S03, or null.
 * @returns {JSX.Element} The panel body.
 */
export default function ChatPanel({ chat, result }) {
  const { messages, busy, ask, retry } = chat;
  const slow = useSlowFlag(busy);
  const logRef = useRef(null);
  const [lastError, setLastError] = useState(null);
  const context = buildChatContext(result);

  // Keep the newest message in view as the log grows.
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  /** Ask a question, attaching the open result's summary when there is one. */
  const send = (text) => ask(text, context ? { context } : {});

  /** Ask about the newest history item by id; the service reads the stored summary. */
  const askLast = async () => {
    setLastError(null);
    try {
      const items = await getPredictions({ limit: 1 });
      if (items.length === 0) {
        setLastError('There is no result in this session yet. Assess an application first.');
        return;
      }
      ask('Why this result?', { prediction_id: items[0].id });
    } catch (err) {
      setLastError(`Could not read the latest result. ${normalizeError(err).message}`);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <Box sx={{ p: 2, pb: 1 }}>
        <Typography variant="caption" sx={{ color: T.ink3, display: 'block' }}>
          Answers come from prepared text. Mode: template answers.
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5, p: 1, bgcolor: T.subtle, borderRadius: 1, color: T.ink2 }}>
          Answers explain how the tool and the latest result work. They support a review and do not decide
          anything about an application. Age, income and employment status are not model inputs and are never given as reasons.
        </Typography>
        <Box role="group" aria-label="Suggested questions" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1.5, maxHeight: { xs: 104, sm: 'none' }, overflowY: 'auto' }}>
          {SUGGESTIONS.map((q) => (
            <Chip key={q} label={q} variant="outlined" onClick={() => send(q)} disabled={busy} />
          ))}
          {!result && (
            <Chip label="Ask about my last result" variant="outlined" color="primary" onClick={askLast} disabled={busy} />
          )}
        </Box>
        {lastError && <Typography role="status" variant="body2" sx={{ color: T.error.fg, mt: 1 }}>{lastError}</Typography>}
      </Box>
      <Box
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        tabIndex={0}
        sx={{ flex: 1, minHeight: 160, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1, px: 2, py: 1 }}
      >
        {messages.length === 0 && (
          <Typography variant="body2" sx={{ color: T.ink3 }}>No questions yet. Pick one above or type your own.</Typography>
        )}
        {messages.map((m) => <ChatMessage key={m.id} message={m} onRetry={retry} disabled={busy} />)}
        {busy && (
          <Typography variant="body2" sx={{ color: T.ink3 }}>
            {slow ? 'Still working. The service is slower than usual…' : 'Thinking…'}
          </Typography>
        )}
      </Box>
      <ChatInput onSend={send} disabled={busy} />
    </Box>
  );
}

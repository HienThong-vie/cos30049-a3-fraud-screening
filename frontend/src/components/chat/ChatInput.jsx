/**
 * Question box for the chat panel (K09, NFR005): labelled multiline field with a 500-character
 * limit and counter, Enter to send, Shift+Enter for a new line, and a Send button.
 */
import { SendOutlined } from '@mui/icons-material';
import { Box, IconButton, TextField, Typography } from '@mui/material';
import { useEffect, useRef, useState } from 'react';

import { CHAT_MAX_LENGTH } from '../../api/chat.js';
import { T } from '../../theme/tokens.js';

/**
 * @param {object} props
 * @param {(text: string) => void} props.onSend Called with the trimmed question.
 * @param {boolean} props.disabled True while a request runs; blocks sending, not typing.
 * @returns {JSX.Element} The input row.
 */
export default function ChatInput({ onSend, disabled }) {
  const [text, setText] = useState('');
  const ref = useRef(null);

  // Why: focus lands in the question box when the drawer opens, so a keyboard user can type at once.
  useEffect(() => { ref.current?.focus(); }, []);

  /** Send when there is text and no request is running, then clear the box. */
  const submit = () => {
    const q = text.trim();
    if (!q || disabled) return;
    onSend(q);
    setText('');
  };

  return (
    <Box sx={{ borderTop: 1, borderColor: 'divider', p: 2, bgcolor: T.surface }}>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-end' }}>
        <TextField
          label="Your question"
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, CHAT_MAX_LENGTH))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          inputRef={ref}
          multiline
          maxRows={5}
          fullWidth
          size="small"
          inputProps={{ maxLength: CHAT_MAX_LENGTH, 'aria-describedby': 'chat-help' }}
        />
        <IconButton aria-label="Send question" color="primary" onClick={submit} disabled={disabled || !text.trim()} sx={{ mb: 0.25 }}>
          <SendOutlined />
        </IconButton>
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mt: 0.5 }}>
        <Typography id="chat-help" variant="caption" sx={{ color: T.ink3 }}>
          Enter sends, Shift+Enter adds a line. Questions are not stored.
        </Typography>
        <Typography variant="caption" sx={{ color: T.ink3, whiteSpace: 'nowrap' }}>
          {text.length}/{CHAT_MAX_LENGTH}
        </Typography>
      </Box>
    </Box>
  );
}

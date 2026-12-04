/**
 * Question box for the chat panel (K09, NFR005): labelled multiline field with a 500-character
 * limit and counter, Enter to send, Shift+Enter for a new line, and a Send button.
 */
import { SendHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { CHAT_MAX_LENGTH } from '../../api/chat.js';
import { Button } from '../ui/button.jsx';
import { Field, FieldDescription, FieldLabel } from '../ui/field.jsx';
import { Textarea } from '../ui/textarea.jsx';

/**
 * @param {object} props
 * @param {(text: string) => void} props.onSend Called with the trimmed question.
 * @param {boolean} props.disabled True while a request runs; blocks sending, not typing.
 * @returns {JSX.Element} The input row.
 */
export default function ChatInput({ onSend, disabled }) {
  const [text, setText] = useState('');
  const ref = useRef(null);

  // Why: focus lands in the question box when the panel opens, so a keyboard user can type at once.
  useEffect(() => { ref.current?.focus(); }, []);

  /** Send when there is text and no request is running, then clear the box. */
  const submit = () => {
    const q = text.trim();
    if (!q || disabled) return;
    onSend(q);
    setText('');
  };

  return (
    <Field className="shrink-0 gap-1.5 border-t bg-card p-3">
      <FieldLabel htmlFor="chat-question" className="text-ui">Your question</FieldLabel>
      <div className="flex items-end gap-2">
        <Textarea
          id="chat-question"
          ref={ref}
          value={text}
          rows={2}
          maxLength={CHAT_MAX_LENGTH}
          aria-describedby="chat-help"
          onChange={(e) => setText(e.target.value.slice(0, CHAT_MAX_LENGTH))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          className="max-h-[min(8rem,20svh)] min-h-10 resize-none"
        />
        <Button size="icon" aria-label="Send question" onClick={submit} disabled={disabled || !text.trim()}>
          <SendHorizontal aria-hidden />
        </Button>
      </div>
      <div className="flex justify-between gap-2">
        <FieldDescription id="chat-help">Enter to send. Shift+Enter for a new line. Reloading clears the chat.</FieldDescription>
        <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">{text.length}/{CHAT_MAX_LENGTH}</span>
      </div>
    </Field>
  );
}

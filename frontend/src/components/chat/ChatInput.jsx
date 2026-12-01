/**
 * Question box for the assistant (K09, T16, NFR005): a labelled multiline field inside one
 * rounded composer with the send button, a 500-character limit and counter, Enter to send and
 * Shift+Enter for a new line.
 */
import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import { CHAT_MAX_LENGTH } from '../../api/chat.js';
import { ArrowUp } from '../icons.js';
import { Button } from '../ui/button.jsx';

/**
 * @param {object} props
 * @param {(text: string) => void} props.onSend Called with the trimmed question.
 * @param {boolean} props.disabled True while a request runs; blocks sending, not typing.
 * @param {boolean} [props.autoFocus] Focus the box on mount (drawer and Assistant page).
 * @param {string} [props.placeholder] Hint shown in the empty box.
 * @param {string} [props.className] Extra classes for the outer wrapper.
 * @param {string} [props.id] Field id; a second composer on the same page needs its own.
 * @returns {JSX.Element} The composer.
 */
export default function ChatInput({
  onSend, disabled, autoFocus = true, placeholder = 'Ask about fraud screening, the model or a result', className,
  id = 'chat-question',
}) {
  const [text, setText] = useState('');
  const ref = useRef(null);

  // Why: in the drawer and on the Assistant page a keyboard user can type at once.
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, [autoFocus]);

  /** Send when there is text and no request is running, then clear the box. */
  const submit = () => {
    const q = text.trim();
    if (!q || disabled) return;
    onSend(q);
    setText('');
  };

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-xs font-medium text-ink-2">Your question</label>
      {/* One bordered composer: the field and the send button read as a single control. */}
      <div className="flex items-end gap-2 rounded-xl border border-input bg-card p-2 pl-3.5 transition-colors has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-ring">
        <textarea
          id={id}
          ref={ref}
          value={text}
          rows={1}
          maxLength={CHAT_MAX_LENGTH}
          placeholder={placeholder}
          aria-describedby={`${id}-help`}
          onChange={(e) => setText(e.target.value.slice(0, CHAT_MAX_LENGTH))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          // The composer draws the 2 px focus ring around field and button together (index.css).
          data-focus="container"
          // The "/" shortcut in AppShell finds the page's composer by this attribute.
          data-assistant-input=""
          className="field-sizing-content max-h-40 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[0.9375rem] leading-6 outline-none placeholder:text-muted-foreground"
        />
        <Button
          size="icon"
          aria-label="Send question"
          onClick={submit}
          disabled={disabled || !text.trim()}
          className="size-9 rounded-lg"
        >
          <ArrowUp aria-hidden weight="bold" />
        </Button>
      </div>
      <div className="flex justify-between gap-2 text-xs text-muted-foreground">
        <p id={`${id}-help`}>Enter sends, Shift+Enter adds a line. Questions are not stored.</p>
        <span className="font-mono whitespace-nowrap">{text.length}/{CHAT_MAX_LENGTH}</span>
      </div>
    </div>
  );
}

/**
 * Question box for the assistant (K09, T16, T18, NFR005): a labelled multiline field inside one
 * rounded composer with an attach button, the send button, a 500-character limit and counter,
 * Enter to send and Shift+Enter for a new line. One file (PDF, CSV, Excel, Word, text, JSON or
 * PowerPoint) can be attached by button or by dropping it on the composer; its type and size
 * are checked here before anything is uploaded. A file alone is enough to send.
 */
import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import { CHAT_MAX_LENGTH } from '../../api/chat.js';
import useFileFormats from '../../hooks/useFileFormats.js';
import { acceptList, checkFile, formatBytes } from '../../utils/fileTypes.js';
import { ArrowUp, Paperclip, X } from '../icons.js';
import { Button } from '../ui/button.jsx';
import FileTypeIcon from './file/FileTypeIcon.jsx';

/**
 * @param {object} props
 * @param {(text: string, file?: File) => void} props.onSend Called with the trimmed question and the attached file, if any.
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
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const ref = useRef(null);
  const pickerRef = useRef(null);
  const spec = useFileFormats();

  // Why: in the drawer and on the Assistant page a keyboard user can type at once.
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, [autoFocus]);

  /** Check one chosen or dropped file and keep it, or explain why it was refused. */
  const take = (files) => {
    if (!files?.length) return;
    if (files.length > 1) {
      setFileError('Attach one file at a time.');
      return;
    }
    const picked = files[0];
    const check = checkFile(picked, spec);
    if (!check.ok) {
      setFile(null);
      setFileError(check.message);
      return;
    }
    setFileError(null);
    setFile(picked);
  };

  /** Drop the attached file and clear any file message. */
  const removeFile = () => {
    setFile(null);
    setFileError(null);
    ref.current?.focus();
  };

  /** Send when there is text or a file and no request is running, then clear the box. */
  const submit = () => {
    const q = text.trim();
    if ((!q && !file) || disabled) return;
    onSend(q, file ?? undefined);
    setText('');
    setFile(null);
    setFileError(null);
  };

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-xs font-medium text-ink-2">Your question</label>
      {/* One bordered composer: the field and the send button read as a single control. */}
      <div
        data-composer=""
        onDragOver={(e) => { if (!disabled) { e.preventDefault(); setDragging(true); } }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) take(Array.from(e.dataTransfer?.files ?? []));
        }}
        className={cn(
          'flex flex-col gap-2 rounded-xl border bg-card p-2 pl-3.5 transition-colors has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-ring',
          dragging ? 'border-dashed border-foreground' : 'border-input',
        )}
      >
        {dragging && <p className="text-xs font-medium text-foreground">Drop the file here to attach it.</p>}
        {file && (
          <div className="flex items-center gap-2 self-start rounded-lg border bg-background py-1 pr-1 pl-2 text-xs">
            <FileTypeIcon name={file.name} className="size-4 shrink-0" />
            <span className="max-w-[14rem] truncate font-medium sm:max-w-xs" title={file.name}>{file.name}</span>
            <span className="font-mono text-muted-foreground">{formatBytes(file.size)}</span>
            <Button variant="ghost" size="icon" className="size-6" aria-label={`Remove ${file.name}`} onClick={removeFile}>
              <X aria-hidden className="size-3.5" />
            </Button>
          </div>
        )}
        <div className="flex items-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Attach a file"
          onClick={() => pickerRef.current?.click()}
          disabled={disabled}
          className="size-9 rounded-lg text-ink-2"
        >
          <Paperclip aria-hidden />
        </Button>
        {/* Why: a real file input (hidden, not removed) so assistive tools and automated checks can set a file. */}
        <input
          ref={pickerRef}
          type="file"
          hidden
          aria-label="Choose a file to attach"
          accept={acceptList(spec)}
          onChange={(e) => { take(Array.from(e.target.files ?? [])); e.target.value = ''; }}
        />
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
          disabled={disabled || (!text.trim() && !file)}
          className="size-9 rounded-lg"
        >
          <ArrowUp aria-hidden weight="bold" />
        </Button>
        </div>
      </div>
      {fileError && <p role="alert" className="text-xs text-error-fg">{fileError}</p>}
      <div className="flex justify-between gap-2 text-xs text-muted-foreground">
        <p id={`${id}-help`}>Enter sends, Shift+Enter adds a line. Questions are not stored. Files are read in memory and never stored.</p>
        <span className="font-mono whitespace-nowrap">{text.length}/{CHAT_MAX_LENGTH}</span>
      </div>
    </div>
  );
}

/**
 * Hook holding the chat conversation for the P2 panel (K09, D4). Messages live in component
 * state only, so a reload clears them and nothing reaches storage (NFR004). It sends one
 * question at a time, lets the analyst cancel a slow one, cancels a pending one on unmount, and
 * keeps a failed or cancelled question so it can be sent again. It also runs one file analysis
 * at a time (T18): the attached File lives in memory only, inside the retry request, and is
 * dropped with the message list (NFR004).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { sendChat } from '../api/chat.js';
import { analyzeFile } from '../api/files.js';

let nextId = 0;
/** A unique message id for this session. */
const newId = () => `m${nextId++}`;

/**
 * @returns {{messages: Array<object>, busy: boolean, startedAt: number|null,
 *   upload: {phase: 'uploading'|'reading', percent: number}|null,
 *   ask: (message: string, extra?: {context?: object, prediction_id?: string}) => Promise<void>,
 *   analyze: (file: File, message?: string, opts?: {fprBudget?: number}) => Promise<void>,
 *   retry: (id: string) => Promise<void>, cancel: () => void}} Conversation state and actions.
 *   A message is `{id, role: 'user'|'assistant'|'error'|'cancelled', text, source?, note?,
 *   disclaimer?, error?, request?, sentAt?}`; a user message may carry `attachment: {name, size}`, and a
 *   finished analysis is `{role: 'file-analysis', analysis}`. `startedAt` is the time the pending request was sent.
 */
export default function useChat() {
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [startedAt, setStartedAt] = useState(null);
  const [upload, setUpload] = useState(null);
  const abortRef = useRef(null);
  const requestRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  /** Send a chat body or a file request and append the reply, the analysis or an error message. */
  const run = useCallback(async (request) => {
    const controller = new AbortController();
    abortRef.current = controller;
    requestRef.current = request;
    setBusy(true);
    setStartedAt(Date.now());
    const isFile = request.kind === 'file';
    setUpload(isFile ? { phase: 'uploading', percent: 0 } : null);
    try {
      if (isFile) {
        const analysis = await analyzeFile(request.file, {
          fprBudget: request.fprBudget,
          question: request.question,
          signal: controller.signal,
          // Why: once the whole body is sent the service still parses and scores it, so the
          // label changes from upload to "reading" instead of sitting at 100%.
          onProgress: (f) => setUpload({ phase: f >= 1 ? 'reading' : 'uploading', percent: Math.round(f * 100) }),
        });
        setMessages((m) => [...m, { id: newId(), role: 'file-analysis', analysis }]);
      } else {
        const res = await sendChat(request, { signal: controller.signal });
        setMessages((m) => [...m, {
          id: newId(), role: 'assistant', text: res.reply, source: res.source, note: res.note, disclaimer: res.disclaimer,
        }]);
      }
    } catch (error) {
      // A cancelled request already left its own "cancelled" entry (see cancel).
      if (controller.signal.aborted) return;
      setMessages((m) => [...m, { id: newId(), role: 'error', error, request }]);
    } finally {
      if (abortRef.current === controller) {
        setBusy(false);
        setStartedAt(null);
        setUpload(null);
      }
    }
  }, []);

  const ask = useCallback(async (message, extra = {}) => {
    const text = message.trim();
    if (!text || busy) return;
    const sentAt = Date.now();
    setMessages((m) => [...m, { id: newId(), role: 'user', text, sentAt }]);
    await run({ message: text, ...extra });
  }, [busy, run]);

  /** Attach one file (with an optional question) and show the analysis when it arrives. */
  const analyze = useCallback(async (file, message = '', { fprBudget = 0.05 } = {}) => {
    if (!file || busy) return;
    const text = message.trim();
    const sentAt = Date.now();
    setMessages((m) => [...m, {
      id: newId(), role: 'user', text, sentAt, attachment: { name: file.name, size: file.size },
    }]);
    await run({ kind: 'file', file, fprBudget, question: text || undefined });
  }, [busy, run]);

  const retry = useCallback(async (id) => {
    if (busy) return;
    const failed = messages.find((m) => m.id === id);
    if (!failed?.request) return;
    setMessages((m) => m.filter((x) => x.id !== id));
    await run(failed.request);
  }, [busy, messages, run]);

  /** Stop waiting for the pending reply; the question stays in the log with "Ask again". */
  const cancel = useCallback(() => {
    const controller = abortRef.current;
    if (!controller || controller.signal.aborted) return;
    controller.abort();
    setBusy(false);
    setStartedAt(null);
    setUpload(null);
    setMessages((m) => [...m, { id: newId(), role: 'cancelled', request: requestRef.current }]);
  }, []);

  return { messages, busy, startedAt, upload, ask, analyze, retry, cancel };
}

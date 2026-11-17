/**
 * Hook holding the chat conversation for the P2 panel (K09). Messages live in component state
 * only, so a reload clears them and nothing reaches storage (NFR004). It sends one question at
 * a time, cancels a pending one on unmount, and keeps a failed question so Retry can resend it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { sendChat } from '../api/chat.js';

let nextId = 0;
/** @returns {string} A unique id for a message in this session. */
const newId = () => `m${nextId++}`;

/**
 * @returns {{messages: Array<object>, busy: boolean,
 *   ask: (message: string, extra?: {context?: object, prediction_id?: string}) => Promise<void>,
 *   retry: (id: string) => Promise<void>}} Conversation state and actions. A message is
 *   `{id, role: 'user'|'assistant'|'error', text, source?, note?, error?, request?}`.
 */
export default function useChat() {
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  /** Send a request body and append the assistant reply or an error message. */
  const run = useCallback(async (request) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    try {
      const res = await sendChat(request, { signal: controller.signal });
      setMessages((m) => [...m, { id: newId(), role: 'assistant', text: res.reply, source: res.source, note: res.note, disclaimer: res.disclaimer }]);
    } catch (error) {
      if (controller.signal.aborted) return;
      setMessages((m) => [...m, { id: newId(), role: 'error', error, request }]);
    } finally {
      if (abortRef.current === controller) setBusy(false);
    }
  }, []);

  const ask = useCallback(async (message, extra = {}) => {
    const text = message.trim();
    if (!text || busy) return;
    setMessages((m) => [...m, { id: newId(), role: 'user', text }]);
    await run({ message: text, ...extra });
  }, [busy, run]);

  const retry = useCallback(async (id) => {
    if (busy) return;
    const failed = messages.find((m) => m.id === id);
    if (!failed?.request) return;
    setMessages((m) => m.filter((x) => x.id !== id));
    await run(failed.request);
  }, [busy, messages, run]);

  return { messages, busy, ask, retry };
}

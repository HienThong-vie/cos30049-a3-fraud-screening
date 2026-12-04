/**
 * Hook holding the chat conversation for the P2 panel (K09, D4). Messages live in component
 * state only, so a reload clears them and nothing reaches storage (NFR004). It sends one
 * question at a time, lets the analyst cancel a slow one, cancels a pending one on unmount, and
 * keeps a failed or cancelled question so it can be sent again.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { sendChat } from '../api/chat.js';

let nextId = 0;
/** @returns {string} A unique id for a message in this session. */
const newId = () => `m${nextId++}`;

/**
 * @returns {{messages: Array<object>, busy: boolean, startedAt: number|null,
 *   ask: (message: string, extra?: {context?: object, prediction_id?: string}) => Promise<void>,
 *   retry: (id: string) => Promise<void>, cancel: () => void}} Conversation state and actions.
 *   A message is `{id, role: 'user'|'assistant'|'error'|'cancelled', text, source?, note?,
 *   disclaimer?, error?, request?, sentAt?}`. `sentAt` is the question's original send time;
 *   `startedAt` is the start time of the pending attempt.
 */
export default function useChat() {
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [startedAt, setStartedAt] = useState(null);
  const abortRef = useRef(null);
  const requestRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  /** Send a request body and append the assistant reply or an error message. */
  const run = useCallback(async (request) => {
    const controller = new AbortController();
    abortRef.current = controller;
    requestRef.current = request;
    setBusy(true);
    setStartedAt(Date.now());
    try {
      const res = await sendChat(request, { signal: controller.signal });
      setMessages((m) => [...m, {
        id: newId(), role: 'assistant', text: res.reply, source: res.source, note: res.note, disclaimer: res.disclaimer,
      }]);
    } catch (error) {
      // A cancelled request already left its own "cancelled" entry (see cancel).
      if (controller.signal.aborted) return;
      setMessages((m) => [...m, { id: newId(), role: 'error', error, request }]);
    } finally {
      if (abortRef.current === controller) {
        setBusy(false);
        setStartedAt(null);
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
    setMessages((m) => [...m, { id: newId(), role: 'cancelled', request: requestRef.current }]);
  }, []);

  return { messages, busy, startedAt, ask, retry, cancel };
}

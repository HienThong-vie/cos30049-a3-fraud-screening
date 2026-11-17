/**
 * In-memory holder for the result currently open on S03, so the chat drawer (outside the page)
 * can send its summary as context. A module variable: never written to storage (NFR004).
 */
import { useSyncExternalStore } from 'react';

/** @type {object|null} */
let current = null;
const listeners = new Set();

/**
 * Set or clear the open result and tell subscribers.
 *
 * @param {object|null} result A POST /api/predict response, or null when no result is open.
 */
export function setCurrentResult(result) {
  current = result;
  listeners.forEach((fn) => fn());
}

/**
 * Subscribe a component to the open result.
 *
 * @returns {object|null} The open result, or null.
 */
export function useCurrentResult() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
  );
}

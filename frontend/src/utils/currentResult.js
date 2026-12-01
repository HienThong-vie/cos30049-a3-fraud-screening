/**
 * In-memory holders for results, so the assistant (outside the result page) can use their
 * summary as context. Module variables only: never written to storage, cleared by a reload
 * (NFR004). A result holds the score, threshold, budget, label and factors; never form values.
 *
 * - `current` is the result open on the result page right now; it is cleared when the page is left.
 * - `last` is the most recent result opened in this session; it stays after the page is left so
 *   the Assistant page can offer it, and the analyst can drop it with clearLastResult().
 */
import { useSyncExternalStore } from 'react';

/** @type {object|null} */
let current = null;
/** @type {object|null} */
let last = null;
const listeners = new Set();

/** Tell every subscriber that a holder changed. */
function emit() {
  listeners.forEach((fn) => fn());
}

/**
 * Subscribe a listener; used by both hooks below.
 *
 * @param {() => void} fn Listener.
 * @returns {() => void} Unsubscribe.
 */
function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Set or clear the open result. A non-null result also becomes the latest result.
 *
 * @param {object|null} result A POST /api/predict response, or null when no result is open.
 */
export function setCurrentResult(result) {
  current = result;
  if (result) last = result;
  emit();
}

/** Forget the latest result, so the assistant stops offering it as context. */
export function clearLastResult() {
  last = null;
  emit();
}

/**
 * Subscribe a component to the open result.
 *
 * @returns {object|null} The open result, or null.
 */
export function useCurrentResult() {
  return useSyncExternalStore(subscribe, () => current);
}

/**
 * Subscribe a component to the latest result of this session.
 *
 * @returns {object|null} The latest result, or null.
 */
export function useLastResult() {
  return useSyncExternalStore(subscribe, () => last);
}

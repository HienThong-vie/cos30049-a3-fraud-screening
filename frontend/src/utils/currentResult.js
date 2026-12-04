/**
 * In-memory holders for results, so the assistant (outside the result page) can use their
 * summary as context. Module variables only: never written to storage, cleared by a reload
 * (NFR004). A result holds the score, threshold, budget, label and factors; never form values.
 *
 * - `current` is the result open on the result page right now; cleared when the page is left.
 * - `last` is the most recent result opened in this session; it stays after the page is left so
 *   the Assistant page can offer it, until clearLastResult().
 */
import { useSyncExternalStore } from 'react';

let current = null;
let last = null;
const listeners = new Set();

/** Tell every subscriber that a holder changed. */
function emit() {
  listeners.forEach((fn) => fn());
}

/** Add a listener for both hooks; returns the unsubscribe function. */
function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Set or clear the open result (a POST /api/predict response or null). A non-null one also becomes the latest. */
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

/** Subscribe a component to the open result. */
export function useCurrentResult() {
  return useSyncExternalStore(subscribe, () => current);
}

/** Subscribe a component to the latest result of this session. */
export function useLastResult() {
  return useSyncExternalStore(subscribe, () => last);
}

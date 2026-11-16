/**
 * Hook for the "Still working..." message (FR010, S05.2).
 */
import { useEffect, useState } from 'react';

/** Delay before a pending request is called slow, in milliseconds. */
export const SLOW_MS = 3000;

/**
 * Turns true once `pending` has stayed true for SLOW_MS, and false again when it ends.
 *
 * @param {boolean} pending True while a request is running.
 * @returns {boolean} Whether the request has been running longer than SLOW_MS.
 */
export default function useSlowFlag(pending) {
  // Remember which pending period went slow, so no state is reset inside the effect.
  const [slowRun, setSlowRun] = useState(0);
  const [run, setRun] = useState(0);
  const [lastPending, setLastPending] = useState(false);
  if (pending !== lastPending) {
    setLastPending(pending);
    if (pending) setRun((n) => n + 1);
  }
  useEffect(() => {
    if (!pending) return undefined;
    const t = setTimeout(() => setSlowRun(run), SLOW_MS);
    return () => clearTimeout(t);
  }, [pending, run]);
  return pending && slowRun === run;
}

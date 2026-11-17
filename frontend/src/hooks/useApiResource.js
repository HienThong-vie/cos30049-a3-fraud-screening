/**
 * Generic loader hook: runs one API call with loading, ready and error states, cancels it on
 * unmount or retry, and exposes a retry function (FR010). Used by the overview, whose three
 * requests fail independently.
 */
import { useCallback, useEffect, useState } from 'react';

import { normalizeError } from '../api/errors.js';

/**
 * @template T
 * @param {(opts: {signal: AbortSignal}) => Promise<T>} loader Request function. Must be a stable
 *   reference (module-level function or useCallback) so it only reruns on retry.
 * @returns {{status: 'loading'|'ready'|'error', data: T|null, error: object|null, retry: () => void}}
 *   Current state; `retry` shows the loading state and fetches again.
 */
export default function useApiResource(loader) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    // Abort so a late answer cannot overwrite the state after unmount or retry.
    const controller = new AbortController();
    loader({ signal: controller.signal })
      .then((data) => setState({ status: 'ready', data, error: null }))
      .catch((err) => {
        if (controller.signal.aborted) return;
        setState({ status: 'error', data: null, error: err?.kind ? err : normalizeError(err) });
      });
    return () => controller.abort();
  }, [loader, tick]);

  const retry = useCallback(() => {
    setState({ status: 'loading', data: null, error: null });
    setTick((n) => n + 1);
  }, []);

  return { ...state, retry };
}

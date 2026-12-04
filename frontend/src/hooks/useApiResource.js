/**
 * Generic loader hook: runs one API call with loading, ready and error states, cancels it on
 * unmount or retry, and exposes a retry function (FR010). Used by pages whose requests fail
 * independently.
 */
import { useCallback, useEffect, useState } from 'react';

import { normalizeError } from '../api/errors.js';

/**
 * Load with `loader({signal})`, which must be a stable reference so it reruns only on retry.
 * Returns `{status: 'loading'|'ready'|'error', data, error, retry}`.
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

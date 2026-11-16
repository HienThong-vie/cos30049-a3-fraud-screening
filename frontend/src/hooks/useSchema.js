/**
 * Hook that loads GET /api/schema with loading, error and retry states (FR010).
 */
import { useCallback, useEffect, useState } from 'react';

import { getSchema } from '../api/schema.js';

/**
 * Load the input schema once and expose a retry.
 *
 * @returns {{status: 'loading'|'ready'|'error', schema: object|null, error: object|null, retry: () => void}}
 *   `status` drives the page; `retry` fetches again.
 */
export default function useSchema() {
  const [state, setState] = useState({ status: 'loading', schema: null, error: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    // Abort on unmount or retry so a late answer cannot overwrite newer state.
    const controller = new AbortController();
    getSchema({ signal: controller.signal })
      .then((schema) => setState({ status: 'ready', schema, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({ status: 'error', schema: null, error });
      });
    return () => controller.abort();
  }, [tick]);

  const retry = useCallback(() => {
    setState({ status: 'loading', schema: null, error: null });
    setTick((n) => n + 1);
  }, []);

  return { ...state, retry };
}

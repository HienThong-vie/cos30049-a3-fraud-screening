/**
 * Hook that polls GET /api/health so the top bar can show whether the service and model
 * are ready (FR010, NFR007).
 */
import { useCallback, useEffect, useState } from 'react';

import { getHealth } from '../api/client.js';

/** Poll interval in ms. */
const POLL_MS = 30000;

/**
 * Track service health.
 *
 * @returns {{state: 'checking'|'ready'|'model_unavailable'|'unreachable', retry: () => void}}
 *   `state` drives the indicator; `retry` re-checks immediately.
 */
export default function useHealth() {
  const [state, setState] = useState('checking');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    // Ignore a late answer after unmount or after a newer check started.
    let active = true;
    getHealth()
      .then((h) => {
        if (!active) return;
        if (h.status !== 'ok') setState('unreachable');
        else setState(h.model_loaded ? 'ready' : 'model_unavailable');
      })
      .catch(() => active && setState('unreachable'));
    const timer = setTimeout(() => setTick((n) => n + 1), POLL_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tick]);

  const retry = useCallback(() => {
    setState('checking');
    setTick((n) => n + 1);
  }, []);

  return { state, retry };
}

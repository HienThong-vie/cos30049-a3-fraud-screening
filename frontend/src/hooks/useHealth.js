/**
 * Hook that polls GET /api/health so the top bar can show whether the service and model are
 * ready (FR010, NFR007), and so the chat panel knows the FraudLM mode (D4).
 */
import { useCallback, useEffect, useState } from 'react';

import { getHealth } from '../api/client.js';

/** Normal poll interval in ms. */
const POLL_MS = 30000;
/** Faster interval while FraudLM is loading, so the chat switches mode soon after it is ready. */
const LOADING_POLL_MS = 5000;

/**
 * Read the FraudLM state from a health body. Older services only send `fraudlm_enabled`.
 *
 * @param {object} h GET /api/health body.
 * @returns {'off'|'loading'|'ready'|'failed'} The language-model state.
 */
export function fraudlmStatusOf(h) {
  const s = h?.fraudlm_status;
  if (s === 'off' || s === 'loading' || s === 'ready' || s === 'failed') return s;
  return h?.fraudlm_enabled ? 'ready' : 'off';
}

/**
 * Track service health.
 *
 * @returns {{state: 'checking'|'ready'|'model_unavailable'|'unreachable',
 *   fraudlm: 'off'|'loading'|'ready'|'failed', retry: () => void}}
 *   `state` drives the indicator, `fraudlm` the chat mode; `retry` re-checks immediately.
 */
export default function useHealth() {
  const [state, setState] = useState('checking');
  const [fraudlm, setFraudlm] = useState('off');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    // Ignore a late answer after unmount or after a newer check started.
    let active = true;
    let timer = null;
    /** Schedule the next check; sooner while the language model is still loading. */
    const next = (ms) => { timer = setTimeout(() => setTick((n) => n + 1), ms); };
    getHealth()
      .then((h) => {
        if (!active) return;
        const lm = fraudlmStatusOf(h);
        setFraudlm(lm);
        if (h.status !== 'ok') setState('unreachable');
        else setState(h.model_loaded ? 'ready' : 'model_unavailable');
        next(lm === 'loading' ? LOADING_POLL_MS : POLL_MS);
      })
      .catch(() => {
        if (!active) return;
        setState('unreachable');
        next(POLL_MS);
      });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tick]);

  const retry = useCallback(() => {
    setState('checking');
    setTick((n) => n + 1);
  }, []);

  return { state, fraudlm, retry };
}

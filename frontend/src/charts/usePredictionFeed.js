/**
 * Hook that keeps the prediction history fresh for live charts (real-time rubric, FR007).
 *
 * It fetches once, refetches straight away when this tab records a prediction, and polls every
 * `intervalMs` while the page is visible. Polling stops when the tab is hidden and one refresh
 * runs when it becomes visible again. A failed refresh keeps the last good list on screen.
 */
import axios from 'axios';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getPredictions } from '../api/predictions.js';
import { subscribePredictions } from '../utils/predictionEvents.js';

/** Poll period in ms: 3 s while the tab is visible, so cases recorded elsewhere appear quickly (real-time). */
export const POLL_MS = 3000;

/** True when two history lists hold the same items in the same order (items never change once recorded). */
function sameIds(a, b) {
  return a.length === b.length && a.every((item, i) => item.id === b[i].id);
}

/** Returns {status: 'loading'|'success'|'error', items, retry}; `limit` caps the newest N items. */
export default function usePredictionFeed({ limit = 50, intervalMs = POLL_MS } = {}) {
  const [state, setState] = useState({ status: 'loading', items: [] });
  const inflight = useRef(null);

  /** Fetch the history once, cancelling any request still running. */
  const refresh = useCallback(() => {
    inflight.current?.abort();
    const controller = new AbortController();
    inflight.current = controller;
    getPredictions({ limit, signal: controller.signal })
      // Keep the old state when the history is unchanged: a new array would redraw the score chart
      // every poll, a 250-750 ms task on a mid-range phone that stutters scrolling (P14).
      .then((items) => setState((prev) => (prev.status === 'success' && sameIds(prev.items, items) ? prev : { status: 'success', items })))
      .catch((err) => {
        if (axios.isCancel(err) || controller.signal.aborted) return;
        // Keep the old markers if we have them; only a first-load failure is shown as an error.
        setState((prev) => (prev.status === 'success' ? prev : { status: 'error', items: [] }));
      });
  }, [limit]);

  useEffect(() => {
    refresh();
    const offEvent = subscribePredictions(refresh);
    let timer = null;
    const start = () => { if (timer === null) timer = setInterval(refresh, intervalMs); };
    const stop = () => { if (timer !== null) { clearInterval(timer); timer = null; } };
    /** Pause polling while hidden; refresh once on return so markers are never stale. */
    const onVisibility = () => {
      if (document.visibilityState === 'visible') { refresh(); start(); } else stop();
    };
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      offEvent();
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      inflight.current?.abort();
    };
  }, [refresh, intervalMs]);

  const retry = useCallback(() => {
    setState({ status: 'loading', items: [] });
    refresh();
  }, [refresh]);

  return { status: state.status, items: state.items, retry };
}

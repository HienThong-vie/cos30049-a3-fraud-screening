/**
 * Hook that loads the session history from GET /api/predictions (T06, FR010) and keeps it
 * fresh: it refetches when a prediction is recorded in this tab, and supports delete and retry.
 */
import { useCallback, useEffect, useState } from 'react';

import { normalizeError } from '../api/errors.js';
import { deletePrediction, getPredictions } from '../api/predictions.js';
import { subscribePredictions } from '../utils/predictionEvents.js';

/**
 * @returns {{status: 'loading'|'ready'|'error', items: Array<object>, error: object|null,
 *   reload: () => void, remove: (id: string) => Promise<'removed'|'gone'|'failed'>}} History state.
 *   `remove` resolves 'gone' when the service no longer has the item (404), which also drops it.
 */
export default function useHistory() {
  const [state, setState] = useState({ status: 'loading', items: [], error: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let controller = new AbortController();
    /** Fetch the list; an older fetch is aborted so a late answer cannot overwrite newer data. */
    const fetchItems = () => {
      controller.abort();
      controller = new AbortController();
      const mine = controller;
      getPredictions({ signal: mine.signal })
        .then((items) => setState({ status: 'ready', items, error: null }))
        .catch((err) => {
          if (mine.signal.aborted) return;
          setState((s) => ({ ...s, status: 'error', error: normalizeError(err) }));
        });
    };
    fetchItems();
    // A prediction recorded in this tab refreshes the list quietly, without a skeleton.
    const off = subscribePredictions(fetchItems);
    return () => {
      off();
      controller.abort();
    };
  }, [tick]);

  /** Show the skeleton and fetch again (Refresh and Retry). */
  const reload = useCallback(() => {
    setState((s) => ({ ...s, status: 'loading', error: null }));
    setTick((n) => n + 1);
  }, []);

  const remove = useCallback(async (id) => {
    const drop = () => setState((s) => ({ ...s, items: s.items.filter((it) => it.id !== id) }));
    try {
      await deletePrediction(id);
      drop();
      return 'removed';
    } catch (err) {
      if (err.status === 404) {
        drop();
        return 'gone';
      }
      return 'failed';
    }
  }, []);

  return { ...state, reload, remove };
}

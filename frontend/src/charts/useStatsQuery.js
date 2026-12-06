/**
 * Hook that runs one chart data request with loading, error and retry state.
 *
 * It cancels the previous request when the parameters change (so a slow old answer can never
 * overwrite a newer one) and can wait a short time before sending (debounce) so rapid filter
 * changes produce one request. Serves FR008 and the P12 performance groundwork.
 */
import axios from 'axios';
import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * `fetcher({signal})` must be memoised by the caller (useCallback); `delay` merges rapid changes.
 * Returns {status: 'loading'|'refreshing'|'success'|'error', data, retry}.
 */
export default function useStatsQuery(fetcher, delay = 0) {
  // `done` records which request produced the stored result; a mismatch means a newer one is running.
  const [done, setDone] = useState({ key: null, data: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const key = useMemo(() => ({}), [fetcher, delay, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetcher({ signal: controller.signal })
        .then((data) => setDone({ key, data, failed: false }))
        .catch((err) => {
          if (axios.isCancel(err)) return; // superseded by a newer request
          setDone({ key, data: null, failed: true });
        });
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetcher, delay, key]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  let status;
  if (done.key === key) status = done.failed ? 'error' : 'success';
  else status = done.data ? 'refreshing' : 'loading'; // keep the old chart visible while refetching
  return { status, data: done.data, retry };
}

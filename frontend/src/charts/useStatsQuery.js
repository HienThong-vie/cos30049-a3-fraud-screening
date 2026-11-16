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
 * @param {(args: {signal: AbortSignal}) => Promise<any>} fetcher Function that performs the request.
 *   It must be memoised by the caller (useCallback) so it only changes when the parameters do.
 * @param {number} [delay] Milliseconds to wait before sending, to merge rapid changes.
 * @returns {{status: 'loading'|'refreshing'|'success'|'error', data: any, retry: () => void}}
 *   Current state and a function that repeats the request.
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

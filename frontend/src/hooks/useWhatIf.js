/**
 * Hook behind the S03 "Try a change" panel (T12). The analyst edits up to a few fields of the
 * in-memory draft; after a pause the hook re-scores the changed copy with `record: false`, so
 * nothing is added to the history, and cancels any older request so a slow answer can never
 * overwrite a newer one. Values stay in component state and are never stored (NFR004).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

import { predict } from '../api/predict.js';
import { buildApplication } from '../utils/formModel.js';
import { validateField } from '../utils/validation.js';

/** Most fields that can be changed at once. */
export const MAX_EDITS = 3;
/** Wait after the last change before a re-score is sent. */
export const WHAT_IF_DELAY_MS = 400;

/**
 * @param {object} options
 * @param {object[]} options.fields Schema fields.
 * @param {{values: Record<string,string>, notRecorded: Record<string,boolean>}|null} options.draft The submitted values.
 * @param {number} options.budget FPR budget of the original result (0.05 or 0.01).
 * @param {number} [options.delayMs] Debounce delay; tests pass a small value.
 * @returns {{edits: Array<{name:string, raw:string, notRecorded:boolean}>, errors: Record<string,string>,
 *   outcome: {status:'idle'|'pending'|'ready'|'error', result: object|null, error: object|null},
 *   addEdit: (name: string) => void, setRaw: (name: string, raw: string) => void,
 *   setNotRecorded: (name: string, checked: boolean) => void, removeEdit: (name: string) => void,
 *   reset: () => void, retry: () => void}} State and actions.
 */
export default function useWhatIf({ fields, draft, budget, delayMs = WHAT_IF_DELAY_MS }) {
  const [edits, setEdits] = useState([]);
  // Latest answer and the request signature it belongs to; derived status below avoids setState in effects.
  const [resp, setResp] = useState(null);
  const [tick, setTick] = useState(0);

  const byName = useMemo(() => Object.fromEntries(fields.map((f) => [f.name, f])), [fields]);

  // Same rules as the Assess form, so an out-of-range value never reaches the service.
  const errors = useMemo(() => {
    const out = {};
    for (const e of edits) {
      const msg = validateField(byName[e.name], e.raw, e.notRecorded);
      if (msg) out[e.name] = msg;
    }
    return out;
  }, [edits, byName]);
  const hasError = Object.keys(errors).length > 0;

  // Nothing to compare until a value actually differs from the submitted one.
  const changed = edits.some(
    (e) => e.raw !== (draft?.values?.[e.name] ?? '') || e.notRecorded !== !!draft?.notRecorded?.[e.name],
  );
  const active = changed && !hasError && Boolean(draft);
  const sig = `${budget}|${tick}|${JSON.stringify(edits)}`;

  useEffect(() => {
    if (!active) return undefined;
    const controller = new AbortController();
    // Why a timer: re-scoring on every keystroke would flood the service; 400 ms after the
    // last change feels live and keeps requests few.
    const timer = setTimeout(async () => {
      const values = { ...draft.values };
      const notRecorded = { ...draft.notRecorded };
      for (const e of edits) {
        values[e.name] = e.raw;
        notRecorded[e.name] = e.notRecorded;
      }
      try {
        const application = buildApplication(fields, values, notRecorded);
        const result = await predict(application, budget, { signal: controller.signal, record: false });
        if (!controller.signal.aborted) setResp({ sig, result, error: null });
      } catch (error) {
        if (!controller.signal.aborted) setResp({ sig, result: null, error });
      }
    }, delayMs);
    // Cleanup runs on the next change or on unmount: it drops the timer and aborts the request.
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, sig, edits, draft, fields, budget, delayMs]);

  /** Status for the UI: idle with no change, pending until the answer for the current values arrives. */
  let outcome = { status: 'idle', result: null, error: null };
  if (active) {
    if (resp?.sig === sig) {
      outcome = resp.error ? { status: 'error', result: null, error: resp.error } : { status: 'ready', result: resp.result, error: null };
    } else {
      // Keep the previous answer on screen (dimmed) while the next one is on its way.
      outcome = { status: 'pending', result: resp?.result ?? null, error: null };
    }
  }

  /** Start changing a field, beginning from its submitted value. */
  const addEdit = useCallback((name) => {
    setEdits((list) => {
      if (list.length >= MAX_EDITS || list.some((e) => e.name === name)) return list;
      const start = draft?.values?.[name] ?? '';
      return [...list, { name, raw: start, notRecorded: !!draft?.notRecorded?.[name] }];
    });
  }, [draft]);

  const setRaw = useCallback((name, raw) => {
    setEdits((list) => list.map((e) => (e.name === name ? { ...e, raw } : e)));
  }, []);

  const setNotRecorded = useCallback((name, checked) => {
    setEdits((list) => list.map((e) => (e.name === name ? { ...e, notRecorded: checked } : e)));
  }, []);

  const removeEdit = useCallback((name) => {
    setEdits((list) => list.filter((e) => e.name !== name));
    setResp(null);
  }, []);
  const reset = useCallback(() => {
    setEdits([]);
    setResp(null);
  }, []);
  const retry = useCallback(() => setTick((n) => n + 1), []);

  return { edits, errors, outcome, addEdit, setRaw, setNotRecorded, removeEdit, reset, retry };
}

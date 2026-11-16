/**
 * Hook holding the Assess form state (FR001, FR002, NFR004). Values live in component state
 * (mirrored to an in-memory draft only); nothing is written to browser storage.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

import { applicationToForm, buildApplication, countFilled } from '../utils/formModel.js';
import { clearDraft, getDraft, setDraft } from '../utils/draftStore.js';
import { validateAll, validateField } from '../utils/validation.js';

/**
 * @param {object[]} fields Schema fields (empty array until the schema loads).
 * @returns {object} Form state and handlers:
 *   values, notRecorded, errors (client), serverErrors, budget, filled, plus
 *   setValue, setNotRecorded, blurField, validateForm, loadApplication, clear, setBudget,
 *   setServerErrors, buildPayload.
 */
export default function useAssessForm(fields) {
  const initial = getDraft();
  const [values, setValues] = useState(initial?.values ?? {});
  const [notRecorded, setNotRecordedState] = useState(initial?.notRecorded ?? {});
  const [budget, setBudget] = useState(initial?.budget ?? 0.05);
  const [errors, setErrors] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  // Fields the user has typed in; blur on an untouched empty field stays quiet.
  const [dirty, setDirty] = useState({});

  // Keep the in-memory draft current so "Edit and resubmit" can restore the form.
  useEffect(() => {
    setDraft({ values, notRecorded, budget });
  }, [values, notRecorded, budget]);

  const byName = useMemo(() => Object.fromEntries(fields.map((f) => [f.name, f])), [fields]);

  /** Re-check one field and store or clear its inline message. */
  const revalidate = useCallback(
    (name, raw, nr) => {
      const f = byName[name];
      if (!f) return;
      const msg = validateField(f, raw, nr);
      setErrors((prev) => {
        const next = { ...prev };
        if (msg) next[name] = msg;
        else delete next[name];
        return next;
      });
    },
    [byName],
  );

  /** Drop the service message for a field once the user edits it. */
  const clearServerError = useCallback((name) => {
    setServerErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }, []);

  /** Store a new raw value and re-validate it if it already shows an error. */
  const setValue = useCallback(
    (name, raw) => {
      setValues((v) => ({ ...v, [name]: raw }));
      setDirty((d) => ({ ...d, [name]: true }));
      clearServerError(name);
      // A field that already shows an error re-validates on every change so it clears at once.
      if (errors[name]) revalidate(name, raw, !!notRecorded[name]);
    },
    [errors, notRecorded, revalidate, clearServerError],
  );

  /** Toggle "Not recorded" for a nullable field and clear its error. */
  const setNotRecorded = useCallback(
    (name, checked) => {
      setNotRecordedState((n) => ({ ...n, [name]: checked }));
      clearServerError(name);
      setErrors((prev) => {
        if (!prev[name]) return prev;
        const next = { ...prev };
        delete next[name];
        return next;
      });
    },
    [clearServerError],
  );

  /** Validate on blur, except for an untouched empty field. */
  const blurField = useCallback(
    (name) => {
      const raw = values[name] ?? '';
      if (!dirty[name] && raw.trim() === '') return;
      revalidate(name, raw, !!notRecorded[name]);
    },
    [values, dirty, notRecorded, revalidate],
  );

  /** Validate every field; returns the error map (also stored for display). */
  const validateForm = useCallback(() => {
    const next = validateAll(fields, values, notRecorded);
    setErrors(next);
    setServerErrors({});
    return next;
  }, [fields, values, notRecorded]);

  /** Fill the form from a sample application and reset errors. */
  const loadApplication = useCallback(
    (application) => {
      const form = applicationToForm(fields, application);
      setValues(form.values);
      setNotRecordedState(form.notRecorded);
      setErrors({});
      setServerErrors({});
      setDirty({});
    },
    [fields],
  );

  /** Empty the form, the in-memory draft and all errors. */
  const clear = useCallback(() => {
    clearDraft();
    setValues({});
    setNotRecordedState({});
    setErrors({});
    setServerErrors({});
    setDirty({});
  }, []);

  /** Build the typed 26-field request body from the current values. */
  const buildPayload = useCallback(
    () => buildApplication(fields, values, notRecorded),
    [fields, values, notRecorded],
  );

  return {
    values,
    notRecorded,
    budget,
    errors,
    serverErrors,
    filled: countFilled(fields, values, notRecorded),
    setValue,
    setNotRecorded,
    blurField,
    validateForm,
    loadApplication,
    clear,
    setBudget,
    setServerErrors,
    buildPayload,
  };
}

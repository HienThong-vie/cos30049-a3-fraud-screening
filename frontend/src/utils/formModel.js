/**
 * Pure helpers that move values between form state, sample cases and the request body.
 * Values stay as text in the form and become typed only in `buildApplication` (NFR004: the
 * result is sent once and never stored).
 */

/** Turn a typed sample application into form state `{values, notRecorded}`. */
export function applicationToForm(fields, application) {
  const values = {};
  const notRecorded = {};
  for (const f of fields) {
    const v = application[f.name];
    if (v === null || v === undefined) {
      values[f.name] = '';
      if (f.nullable) notRecorded[f.name] = true;
    } else {
      values[f.name] = String(v);
    }
  }
  return { values, notRecorded };
}

/**
 * Build the 26-field request body. Only schema fields are read, so a stray key can never be
 * sent (OOS07). A ticked "Not recorded" box sends null, never -1.
 */
export function buildApplication(fields, values, notRecorded) {
  const out = {};
  for (const f of fields) {
    if (f.nullable && notRecorded[f.name]) out[f.name] = null;
    else if (f.kind === 'category') out[f.name] = values[f.name];
    else out[f.name] = Number(values[f.name].trim());
  }
  return out;
}

/** Count fields that have an answer (a value or "Not recorded"). */
export function countFilled(fields, values, notRecorded) {
  return fields.filter(
    (f) => (f.nullable && notRecorded[f.name]) || (values[f.name] ?? '').trim() !== '',
  ).length;
}

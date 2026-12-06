/**
 * Client-side validation that mirrors the server rules (FR002, D3). Strict: no bool or string
 * coercion, ints may be whole numbers written as 12 or 12.0, categories are case-sensitive.
 * The same function runs on blur and on submit so the two never disagree.
 */

/** Matches a plain decimal number such as 12, -3.5, .5 or 1e3. */
const NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** Allowed range for helper and error text, for example "0 to 429". */
export function rangeText(field) {
  return `${field.min} to ${field.max}`;
}

/**
 * Validate one field. `raw` is the typed text (or chosen option value); `notRecorded` is the
 * "Not recorded" box. Returns a short inline message without the field label, or null if valid.
 */
export function validateField(field, raw, notRecorded) {
  if (notRecorded && field.nullable) return null;
  const text = (raw ?? '').trim();

  if (field.kind === 'category' || field.kind === 'binary') {
    const ok = text !== '' && field.options.some((o) => String(o.value) === text);
    return ok ? null : 'Choose one of the listed options.';
  }

  if (text === '') {
    return `Required. Enter ${field.kind === 'int' ? 'a whole number' : 'a number'} from ${rangeText(field)}.`;
  }
  if (!NUMBER_RE.test(text) || !Number.isFinite(Number(text))) {
    return `Must be a number. You entered "${text}".`;
  }
  const n = Number(text);
  if (field.kind === 'int' && !Number.isInteger(n)) {
    return `Must be a whole number from ${rangeText(field)}. You entered ${text}.`;
  }
  if (n < field.min || n > field.max) {
    return `Must be from ${rangeText(field)}. You entered ${text}.`;
  }
  return null;
}

/** Validate every field; returns messages by field name (empty when all are valid). */
export function validateAll(fields, values, notRecorded) {
  const errors = {};
  for (const f of fields) {
    const msg = validateField(f, values[f.name], !!notRecorded[f.name]);
    if (msg) errors[f.name] = msg;
  }
  return errors;
}

/** Rewrite an inline message as a full sentence for the error summary. */
export function summaryText(label, message) {
  if (message.startsWith('Required.')) return `${label} is required.${message.slice(9)}`;
  if (message.startsWith('Choose one')) return `Choose one of the listed options for ${label}.`;
  return `${label} ${message.charAt(0).toLowerCase()}${message.slice(1)}`;
}

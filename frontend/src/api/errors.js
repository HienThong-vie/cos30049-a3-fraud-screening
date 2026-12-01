/**
 * Error normaliser for the API client (FR010, NFR007). Turns any Axios failure into one typed
 * object so screens never inspect raw responses, and never show stack traces or raw bodies.
 */

/**
 * @typedef {object} ApiIssue
 * @property {string|null} field Model field the message belongs to, or null for a general message.
 * @property {string} message Safe, field-specific text from the service.
 *
 * @typedef {object} UiError
 * @property {'validation'|'file_too_large'|'unsupported_file'|'file_unreadable'|'model_unavailable'|'server'|'network'|'timeout'|'unknown'} kind Error family.
 * @property {number|null} status HTTP status, when there was a response.
 * @property {string} message Short text safe to show to a user.
 * @property {ApiIssue[]} issues Per-field issues (only for `validation`).
 */

/**
 * Pull the field name out of a FastAPI `loc` path such as ["body","application","velocity_6h"].
 *
 * @param {Array<string|number>} loc Location path from a 422 item.
 * @returns {string|null} The last string segment unless it is a request wrapper, else null.
 */
function fieldFromLoc(loc) {
  if (!Array.isArray(loc) || loc.length === 0) return null;
  const last = String(loc[loc.length - 1]);
  return ['body', 'application', 'query'].includes(last) ? null : last;
}

/**
 * Convert a thrown value into a typed UI error.
 *
 * @param {unknown} err Anything thrown by an Axios call.
 * @returns {UiError} The normalised error.
 */
export function normalizeError(err) {
  const e = /** @type {any} */ (err);
  if (e?.code === 'ERR_CANCELED') {
    return { kind: 'unknown', status: null, message: 'The request was cancelled.', issues: [] };
  }
  const res = e?.response;
  if (!res) {
    if (e?.code === 'ECONNABORTED' || e?.code === 'ETIMEDOUT' || /timeout/i.test(String(e?.message ?? ''))) {
      return { kind: 'timeout', status: null, message: 'The service took too long to answer.', issues: [] };
    }
    return { kind: 'network', status: null, message: 'The service could not be reached.', issues: [] };
  }
  const { status, data } = res;
  // Why: with the API down, the Vite dev proxy (or a reverse proxy) answers 5xx with an empty
  // or plain-text body. The real service always answers JSON with a `detail`, so a 5xx without
  // one means nothing behind the proxy replied: treat it as unreachable, not as a server fault.
  if (status >= 500 && !(data && typeof data === 'object' && 'detail' in data)) {
    return { kind: 'network', status, message: 'The service could not be reached.', issues: [] };
  }
  if (status === 413) {
    return { kind: 'file_too_large', status, message: 'The file is larger than the service accepts.', issues: [] };
  }
  if (status === 415) {
    return { kind: 'unsupported_file', status, message: 'The service cannot read this type of file.', issues: [] };
  }
  // Why: a 422 located on the upload field means the file itself cannot be read (empty,
  // encrypted, damaged); the server text says which, so show it.
  const fileIssue = status === 422 && Array.isArray(data?.detail) ? data.detail.find((d) => d?.loc?.[1] === 'file') : null;
  if (fileIssue) {
    return { kind: 'file_unreadable', status, message: String(fileIssue.msg ?? 'The file could not be read.'), issues: [] };
  }
  if (status === 422 && Array.isArray(data?.detail)) {
    const issues = data.detail.map((d) => ({
      field: fieldFromLoc(d.loc),
      message: String(d.msg ?? 'Invalid value.'),
    }));
    return { kind: 'validation', status, message: 'The service rejected the values.', issues };
  }
  if (status === 503) {
    return { kind: 'model_unavailable', status, code: data?.code ?? 'MODEL_UNAVAILABLE', message: 'The scoring model is not available right now.', issues: [] };
  }
  if (status >= 500) {
    return { kind: 'server', status, message: 'The service had an unexpected problem.', issues: [] };
  }
  return { kind: 'unknown', status, message: 'The request could not be completed.', issues: [] };
}

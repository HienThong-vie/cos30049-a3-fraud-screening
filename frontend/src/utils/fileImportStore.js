/**
 * In-memory holder for the imported file and its results, so they survive a trip to /result and
 * back. A plain module variable: never localStorage, sessionStorage or the network, and a reload
 * clears it (NFR004). Shape: `{file, result}`.
 */
let held = null;

/** The kept `{file, result}`, or null. */
export function getImport() {
  return held;
}

/** Keep `next` as the current import. */
export function setImport(next) {
  held = next;
}

/** Forget the import ("Clear file"). */
export function clearImport() {
  held = null;
}

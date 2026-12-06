/**
 * In-memory holder for the unsent form so "Edit and resubmit" can restore it after a route
 * change. A plain module variable: never localStorage, sessionStorage or the network, and a
 * reload clears it (NFR004). Shape: `{values, notRecorded, budget}`.
 */
let draft = null;

/** The current draft, or null. */
export function getDraft() {
  return draft;
}

/** Keep `next` as the draft. */
export function setDraft(next) {
  draft = next;
}

/** Forget the draft ("Clear form" and "New application"). */
export function clearDraft() {
  draft = null;
}

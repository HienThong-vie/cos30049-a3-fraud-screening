/**
 * In-memory holder for the unsent form so "Edit and resubmit" can restore it after a route
 * change. It is a plain module variable: it never touches localStorage, sessionStorage or the
 * network, and a page reload clears it (NFR004).
 */

/** @type {{values: Record<string, string>, notRecorded: Record<string, boolean>, budget: number}|null} */
let draft = null;

/**
 * @returns {{values: Record<string, string>, notRecorded: Record<string, boolean>, budget: number}|null}
 *   The current draft, or null.
 */
export function getDraft() {
  return draft;
}

/**
 * @param {{values: Record<string, string>, notRecorded: Record<string, boolean>, budget: number}} next
 *   The draft to keep.
 */
export function setDraft(next) {
  draft = next;
}

/** Forget the draft (used by "Clear form" and "New application"). */
export function clearDraft() {
  draft = null;
}

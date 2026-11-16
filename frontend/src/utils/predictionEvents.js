/**
 * Tiny event channel that tells live views a prediction was just recorded in this tab (FR007, real-time).
 *
 * The predict flow calls `notifyPrediction()` after a successful, recorded request; the score
 * histogram subscribes and refetches the in-memory history at once instead of waiting for its
 * next poll. It carries no data, so no form value can leak through it (NFR004).
 */

const channel = new EventTarget();
const EVENT_NAME = 'prediction-recorded';

/** Announce that a new prediction was recorded by the back end. */
export function notifyPrediction() {
  channel.dispatchEvent(new Event(EVENT_NAME));
}

/**
 * Listen for recorded predictions.
 *
 * @param {() => void} callback Called after each recorded prediction.
 * @returns {() => void} A function that removes the listener.
 */
export function subscribePredictions(callback) {
  channel.addEventListener(EVENT_NAME, callback);
  return () => channel.removeEventListener(EVENT_NAME, callback);
}

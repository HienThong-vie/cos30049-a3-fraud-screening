/**
 * Tiny event channel telling live views that a prediction was recorded in this tab (real time).
 * The score histogram refetches the history at once instead of waiting for its next poll.
 * It carries no data, so no form value can leak through it (NFR004).
 */
const channel = new EventTarget();
const EVENT_NAME = 'prediction-recorded';

/** Announce that the back end recorded a new prediction. */
export function notifyPrediction() {
  channel.dispatchEvent(new Event(EVENT_NAME));
}

/** Listen for recorded predictions; returns the function that removes the listener. */
export function subscribePredictions(callback) {
  channel.addEventListener(EVENT_NAME, callback);
  return () => channel.removeEventListener(EVENT_NAME, callback);
}

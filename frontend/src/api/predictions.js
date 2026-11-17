/**
 * History feed wrapper (FR009). GET /api/predictions returns result summaries only (id, time,
 * score, threshold, budget, label, top factors); it never holds application values (D1, NFR004).
 */
import { api } from './client.js';
import { normalizeError } from './errors.js';
import { notifyPrediction } from '../utils/predictionEvents.js';

/**
 * Fetch the in-memory prediction history, newest first.
 *
 * @param {{limit?: number, signal?: AbortSignal}} [options] Newest-N cap and abort signal.
 * @returns {Promise<Array<{id:string, scored_at:string, score:number, threshold:number,
 *   fpr_budget:number, label:string, factors:Array}>>} The history items.
 */
export async function getPredictions({ limit, signal } = {}) {
  const { data } = await api.get('/api/predictions', { params: limit ? { limit } : undefined, signal });
  return data.items;
}

/**
 * Remove one history item (T06). Tells live charts to refresh because the history changed.
 *
 * @param {string} id The prediction id.
 * @returns {Promise<void>} Resolves when removed.
 * @throws {import('./errors.js').UiError} A normalised error; `status` is 404 for an unknown id.
 */
export async function deletePrediction(id) {
  try {
    await api.delete(`/api/predictions/${encodeURIComponent(id)}`);
    notifyPrediction();
  } catch (err) {
    throw normalizeError(err);
  }
}

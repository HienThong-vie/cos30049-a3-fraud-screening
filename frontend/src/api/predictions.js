/**
 * History feed wrapper (FR009). GET /api/predictions returns result summaries only (id, time,
 * score, threshold, budget, label, top factors); it never holds application values (D1, NFR004).
 */
import { api } from './client.js';

/**
 * Fetch the in-memory prediction history, newest first.
 *
 * @param {{limit?: number, signal?: AbortSignal}} [options] Newest-N cap and abort signal.
 * @returns {Promise<Array<{id:string, scored_at:string, score:number, threshold:number,
 *   fpr_budget:number, label:string}>>} The history items.
 */
export async function getPredictions({ limit, signal } = {}) {
  const { data } = await api.get('/api/predictions', { params: limit ? { limit } : undefined, signal });
  return data.items;
}

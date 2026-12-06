/**
 * History feed wrapper (FR009). GET /api/predictions returns result summaries only, never
 * application values (D1, NFR004).
 */
import { api } from './client.js';
import { normalizeError } from './errors.js';
import { notifyPrediction } from '../utils/predictionEvents.js';

/** Fetch the in-memory prediction history, newest first (optionally the newest `limit`). */
export async function getPredictions({ limit, signal } = {}) {
  const { data } = await api.get('/api/predictions', { params: limit ? { limit } : undefined, signal });
  return data.items;
}

/** Remove one history item (T06) and refresh live charts. Throws a UiError; status 404 if unknown. */
export async function deletePrediction(id) {
  try {
    await api.delete(`/api/predictions/${encodeURIComponent(id)}`);
    notifyPrediction();
  } catch (err) {
    throw normalizeError(err);
  }
}

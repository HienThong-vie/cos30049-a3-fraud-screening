/**
 * Model card endpoint wrapper (FR006, FR009). Supplies thresholds, test-month metrics, the
 * fairness note and limitations, so no figure is hard-coded in the UI.
 */
import { api } from './client.js';
import { normalizeError } from './errors.js';

/** Fetch the GET /api/model body. Throws a UiError. */
export async function getModelCard({ signal } = {}) {
  try {
    const { data } = await api.get('/api/model', { signal });
    return data;
  } catch (err) {
    throw normalizeError(err);
  }
}

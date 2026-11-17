/**
 * Model card endpoint wrapper (FR006, FR009). Supplies the thresholds, test-month metrics,
 * fairness note and limitations shown on the overview, so no figure is hard-coded in the UI.
 */
import { api } from './client.js';
import { normalizeError } from './errors.js';

/**
 * Fetch the model card.
 *
 * @param {{signal?: AbortSignal}} [opts] Optional abort signal.
 * @returns {Promise<{name: string, experiment: string, headline_budget: number,
 *   budgets: Array<{label: string, fpr_budget: number, threshold: number, test_recall: number,
 *   test_fpr: number, test_precision: number}>, fairness_note: string, limitations: string[]}>}
 *   The GET /api/model body.
 * @throws {import('./errors.js').UiError} A normalised error.
 */
export async function getModelCard({ signal } = {}) {
  try {
    const { data } = await api.get('/api/model', { signal });
    return data;
  } catch (err) {
    throw normalizeError(err);
  }
}

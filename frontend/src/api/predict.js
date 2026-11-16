/**
 * Prediction endpoint wrapper (FR003, FR009). The request body is built in memory and sent
 * once; nothing is logged or stored (NFR004).
 */
import { api } from './client.js';
import { normalizeError } from './errors.js';

/**
 * Score one application.
 *
 * @param {Record<string, string|number|null>} application The 26 model fields; missing ones are null.
 * @param {number} fprBudget 0.05 or 0.01.
 * @param {{signal?: AbortSignal}} [opts] Optional abort signal (used by what-if later).
 * @returns {Promise<object>} The PredictResponse body.
 * @throws {import('./errors.js').UiError} A normalised error.
 */
export async function predict(application, fprBudget, { signal } = {}) {
  try {
    const { data } = await api.post(
      '/api/predict',
      { application, fpr_budget: fprBudget },
      { signal },
    );
    return data;
  } catch (err) {
    throw normalizeError(err);
  }
}

/**
 * Prediction endpoint wrapper (FR003, FR009). The request body is built in memory and sent
 * once; nothing is logged or stored (NFR004).
 */
import { api } from './client.js';
import { notifyPrediction } from '../utils/predictionEvents.js';
import { normalizeError } from './errors.js';

/**
 * Score one application.
 *
 * @param {Record<string, string|number|null>} application The 26 model fields; missing ones are null.
 * @param {number} fprBudget 0.05 or 0.01.
 * @param {{signal?: AbortSignal, record?: boolean}} [opts] Abort signal (what-if) and `record`; false
 *   scores without adding a history entry (budget switch and what-if).
 * @returns {Promise<object>} The PredictResponse body.
 * @throws {import('./errors.js').UiError} A normalised error.
 */
export async function predict(application, fprBudget, { signal, record = true } = {}) {
  try {
    const { data } = await api.post(
      '/api/predict',
      { application, fpr_budget: fprBudget, ...(record ? {} : { record: false }) },
      { signal },
    );
    // A recorded result changes the history, so live charts refresh straight away.
    if (record) notifyPrediction();
    return data;
  } catch (err) {
    throw normalizeError(err);
  }
}

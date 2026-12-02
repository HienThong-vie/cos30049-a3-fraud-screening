/**
 * Prediction endpoint wrapper (FR003, FR009). The body is built in memory and sent once;
 * nothing is logged or stored (NFR004).
 */
import { api } from './client.js';
import { notifyPrediction } from '../utils/predictionEvents.js';
import { normalizeError } from './errors.js';

/**
 * Score one application (26 model fields, missing ones null). `record: false` scores without a
 * history entry (budget switch and what-if). Throws a normalised UiError.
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

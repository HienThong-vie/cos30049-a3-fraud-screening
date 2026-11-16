/**
 * Schema endpoint wrapper (D3): the form is built from GET /api/schema, never hard-coded.
 */
import { api } from './client.js';
import { normalizeError } from './errors.js';

/**
 * Fetch the input schema (sections plus the 26 model fields).
 *
 * @param {{signal?: AbortSignal}} [opts] Optional abort signal.
 * @returns {Promise<{sections: Array<{id: string, title: string, description?: string}>, fields: object[]}>}
 *   The schema body.
 * @throws {import('./errors.js').UiError} A normalised error.
 */
export async function getSchema({ signal } = {}) {
  try {
    const { data } = await api.get('/api/schema', { signal });
    return data;
  } catch (err) {
    throw normalizeError(err);
  }
}

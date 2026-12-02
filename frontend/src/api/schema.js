/**
 * Schema endpoint wrapper (D3): the form is built from GET /api/schema, never hard-coded.
 */
import { api } from './client.js';
import { normalizeError } from './errors.js';

/** Fetch the input schema: `{sections, fields}` for the 26 model fields. Throws a UiError. */
export async function getSchema({ signal } = {}) {
  try {
    const { data } = await api.get('/api/schema', { signal });
    return data;
  } catch (err) {
    throw normalizeError(err);
  }
}

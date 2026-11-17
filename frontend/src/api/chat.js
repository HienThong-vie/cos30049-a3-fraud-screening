/**
 * Chat endpoint wrapper (K09, FR009). POST /api/chat answers analyst questions with template
 * text built from served sources. The request carries a question plus, at most, the five-field
 * summary of a result or a history id; it never carries form values (NFR004).
 */
import { api } from './client.js';
import { normalizeError } from './errors.js';

/** Longest question the service accepts, in characters. */
export const CHAT_MAX_LENGTH = 500;

/**
 * Ask one question.
 *
 * @param {{message: string, context?: object, prediction_id?: string}} body The question and at
 *   most one of `context` (see buildChatContext) or `prediction_id`.
 * @param {{signal?: AbortSignal}} [opts] Optional abort signal.
 * @returns {Promise<{reply: string, source: string, intent: string, sources: string[],
 *   note: string|null, disclaimer: string}>} The POST /api/chat body.
 * @throws {import('./errors.js').UiError} A normalised error.
 */
export async function sendChat(body, { signal } = {}) {
  try {
    const { data } = await api.post('/api/chat', body, { signal });
    return data;
  } catch (err) {
    throw normalizeError(err);
  }
}

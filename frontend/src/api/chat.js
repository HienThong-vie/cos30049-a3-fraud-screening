/**
 * Chat endpoint wrapper (K09, FR009, D4). POST /api/chat answers analyst questions with
 * template text built from served sources, or with the optional FraudLM language model when it
 * is ready. The request carries a question plus, at most, the five-field summary of a result or
 * a history id; it never carries form values (NFR004).
 */
import { api } from './client.js';
import { normalizeError } from './errors.js';

/** Longest question the service accepts, in characters. */
export const CHAT_MAX_LENGTH = 500;
/** Time limit for one chat request, in ms (model replies are slow on CPU). */
export const CHAT_TIMEOUT_MS = 120000;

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
    // Why a longer timeout here only: a FraudLM reply on CPU takes 20 to 60 s, far above the
    // 10 s default that every other call keeps.
    const { data } = await api.post('/api/chat', body, { signal, timeout: CHAT_TIMEOUT_MS });
    return data;
  } catch (err) {
    throw normalizeError(err);
  }
}

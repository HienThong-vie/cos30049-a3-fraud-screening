/**
 * Shared assistant state (T16). The shell owns one conversation (useChat) and the FraudLM mode
 * from the health check, and hands them to every place the assistant appears: the Assistant page,
 * the panel beside a result and the side drawer. One conversation means a question asked on the
 * result page is still there on the Assistant page. Nothing here touches storage (NFR004).
 */
import { createContext, useContext } from 'react';

/**
 * @typedef {object} AssistantState
 * @property {ReturnType<import('./useChat.js').default>} chat The conversation and its actions.
 * @property {'off'|'loading'|'ready'|'failed'} fraudlm Language-model state from GET /api/health.
 * @property {() => void} openDrawer Opens the assistant side drawer over the current page.
 */

/** Context value; null outside the shell (tests render panels with explicit props instead). */
export const AssistantContext = createContext(/** @type {AssistantState|null} */ (null));

/**
 * Read the shared assistant state.
 *
 * @returns {AssistantState|null} The state, or null when rendered outside the shell.
 */
export default function useAssistant() {
  return useContext(AssistantContext);
}

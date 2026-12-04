/**
 * Builds the chat `context` object from a prediction result (K09, NFR004, OOS07).
 */

/**
 * Keep only the five fields the chat endpoint accepts (score, threshold, fpr_budget, label,
 * factors with field, direction, contribution); no form value is ever part of a result.
 * Returns undefined when there is no result.
 */
export function buildChatContext(result) {
  if (!result) return undefined;
  return {
    score: result.score,
    threshold: result.threshold,
    fpr_budget: result.fpr_budget,
    label: result.label,
    // Why: the API allows at most 10 factors and ignores labels, so send neither extras nor more.
    factors: (result.factors ?? []).slice(0, 10).map((f) => ({
      field: f.field,
      direction: f.direction,
      contribution: f.contribution,
    })),
  };
}

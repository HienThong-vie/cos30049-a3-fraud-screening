/**
 * Chart statistics API calls (FR006-FR008). Thin wrappers over the shared Axios client for
 * GET /api/stats/monthly and GET /api/stats/category. Each accepts an AbortSignal so a stale
 * request can be cancelled when the filters change.
 */
import { api } from './client.js';

/** Monthly fraud-rate series: {rows, dev_months, test_months, source, ci}. */
export async function getMonthlyStats({ signal } = {}) {
  const { data } = await api.get('/api/stats/monthly', { signal });
  return data;
}

/** Fraud rate per level of one feature over `months` [first, last]; with no feature it only lists features. */
export async function getCategoryStats({ feature, months, signal } = {}) {
  const params = {};
  if (feature) params.feature = feature;
  if (months) params.months = `${months[0]}-${months[1]}`;
  const { data } = await api.get('/api/stats/category', { params, signal });
  return data;
}

/** Pre-binned model-score distribution for the test sample (chart 3). */
export async function getScoreDistribution({ signal } = {}) {
  const { data } = await api.get('/api/stats/score_distribution', { signal });
  return data;
}

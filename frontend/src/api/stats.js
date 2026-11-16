/**
 * Chart statistics API calls (FR006-FR008). Thin wrappers over the shared Axios client for
 * GET /api/stats/monthly and GET /api/stats/category. Each accepts an AbortSignal so a stale
 * request can be cancelled when the filters change.
 */
import { api } from './client.js';

/**
 * Fetch the monthly fraud-rate series.
 *
 * @param {{signal?: AbortSignal}} [options] Optional abort signal.
 * @returns {Promise<{rows: Array<{month:number,n:number,frauds:number,rate:number,ci_low:number,ci_high:number}>,
 *   dev_months:number[], test_months:number[], source:string, ci:string}>} Parsed body.
 */
export async function getMonthlyStats({ signal } = {}) {
  const { data } = await api.get('/api/stats/monthly', { signal });
  return data;
}

/**
 * Fetch fraud rate per level of one feature over a month range.
 *
 * @param {{feature?: string, months?: [number, number], signal?: AbortSignal}} [options]
 *   With no feature the response only lists the available features.
 * @returns {Promise<{feature?: string, months: number[], features: Array<{name:string,label:string,kind:string}>,
 *   overall?: {n:number,frauds:number,rate:number},
 *   levels?: Array<{level:string|number,n:number,frauds:number,rate:number,ci_low:number,ci_high:number}>}>}
 *   Parsed body.
 */
export async function getCategoryStats({ feature, months, signal } = {}) {
  const params = {};
  if (feature) params.feature = feature;
  if (months) params.months = `${months[0]}-${months[1]}`;
  const { data } = await api.get('/api/stats/category', { params, signal });
  return data;
}

/**
 * Fetch the pre-binned model-score distribution for the test sample (chart 3).
 *
 * @param {{signal?: AbortSignal}} [options] Optional abort signal.
 * @returns {Promise<{bin_edges:number[], classes:{fraud:number[],legit:number[]},
 *   sample_rows:number, source:string,
 *   thresholds:Record<string,{value:number,tp:number,fp:number,flagged:number}>}>} Parsed body.
 */
export async function getScoreDistribution({ signal } = {}) {
  const { data } = await api.get('/api/stats/score_distribution', { signal });
  return data;
}

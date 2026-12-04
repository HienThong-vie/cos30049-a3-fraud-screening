/**
 * Axios client for the fraud-screening API. Every network call in the app goes through
 * this module so the base URL, timeout and error handling live in one place.
 */
import axios from 'axios';

/** Shared Axios instance. An empty base URL means "same origin" (the Vite proxy in development). */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

/** GET /api/health: the parsed body. Throws the Axios error when the request fails or times out. */
export async function getHealth() {
  const { data } = await api.get('/api/health');
  return data;
}

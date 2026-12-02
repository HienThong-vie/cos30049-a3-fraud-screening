/**
 * File analysis endpoints (T18, H12, FR009, NFR004). GET /api/files/formats lists the accepted
 * types and limits; POST /api/files/analyze reads one attached file in memory, scores the
 * application records it holds and returns a file analysis. The file is sent as multipart form
 * data and is never kept by the front end beyond the request.
 */
import { api } from './client.js';
import { normalizeError } from './errors.js';

/** Time limit for one analysis, in ms (large files are parsed and scored in a batch). */
export const FILE_TIMEOUT_MS = 120000;

/** Fetch the accepted formats and limits; throws a normalised UiError. */
export async function getFileFormats({ signal } = {}) {
  try {
    const { data } = await api.get('/api/files/formats', { signal });
    return data;
  } catch (err) {
    throw normalizeError(err);
  }
}

/**
 * Upload one file for analysis (`fprBudget` 0.05 or 0.01; `onProgress` gets 0..1 while the body
 * uploads). Resolves to the POST /api/files/analyze body; throws a normalised UiError.
 */
export async function analyzeFile(file, { fprBudget = 0.05, question, signal, onProgress } = {}) {
  const form = new FormData();
  form.append('file', file);
  form.append('fpr_budget', String(fprBudget));
  const q = question?.trim();
  if (q) form.append('question', q);
  try {
    const { data } = await api.post('/api/files/analyze', form, {
      signal,
      timeout: FILE_TIMEOUT_MS,
      // Why: the shared client defaults to JSON, and Axios would then turn the form into JSON.
      // Naming multipart lets the browser add the boundary.
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.min(1, e.loaded / e.total));
      },
    });
    return data;
  } catch (err) {
    throw normalizeError(err);
  }
}

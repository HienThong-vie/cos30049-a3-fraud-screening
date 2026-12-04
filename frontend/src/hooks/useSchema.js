/**
 * Hook that loads GET /api/schema with loading, error and retry states (FR010).
 */
import { getSchema } from '../api/schema.js';
import useApiResource from './useApiResource.js';

/** Load the input schema once: `{status: 'loading'|'ready'|'error', schema, error, retry}`. */
export default function useSchema() {
  const { status, data, error, retry } = useApiResource(getSchema);
  return { status, schema: data, error, retry };
}

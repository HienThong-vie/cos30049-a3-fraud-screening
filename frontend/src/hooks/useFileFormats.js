/**
 * Hook returning the accepted file formats and limits (T18). It asks GET /api/files/formats once
 * per page load, shares the answer between composers, and falls back to built-in constants when
 * the call fails, so the type and size check works with the service down.
 */
import { useEffect, useState } from 'react';

import { getFileFormats } from '../api/files.js';
import { FALLBACK_FORMATS } from '../utils/fileTypes.js';

/** Shared in-flight or settled request, so three composers cause one call. */
let pending = null;

/** Forget the shared request (used by tests). */
export function resetFileFormats() {
  pending = null;
}

/**
 * @returns {typeof FALLBACK_FORMATS} The formats and limits, the fallback until the call answers.
 */
export default function useFileFormats() {
  const [spec, setSpec] = useState(FALLBACK_FORMATS);
  useEffect(() => {
    let live = true;
    pending ??= Promise.resolve()
      .then(() => getFileFormats())
      .catch(() => FALLBACK_FORMATS);
    pending.then((s) => { if (live && s?.formats?.length) setSpec(s); });
    return () => { live = false; };
  }, []);
  return spec;
}

/**
 * Hook that tracks a CSS media query (NFR006). The shell uses it to swap the sidebar for the
 * bottom navigation and the charts use it to shorten labels on phones.
 */
import { useCallback, useSyncExternalStore } from 'react';

/** True while `query` (e.g. "(min-width: 900px)") matches; false where matchMedia is missing (tests). */
export default function useMediaQuery(query) {
  const subscribe = useCallback((onChange) => {
    if (typeof window.matchMedia !== 'function') return () => {};
    const list = window.matchMedia(query);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);
  const read = () => (typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false);
  return useSyncExternalStore(subscribe, read, () => false);
}

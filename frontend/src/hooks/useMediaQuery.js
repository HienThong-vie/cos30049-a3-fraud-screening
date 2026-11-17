/**
 * Hook that tracks a CSS media query (NFR006). The shell uses it to swap the sidebar for the
 * bottom navigation and the charts use it to shorten labels on phones.
 */
import { useCallback, useSyncExternalStore } from 'react';

/**
 * @param {string} query A media query such as "(min-width: 900px)".
 * @returns {boolean} True while the query matches. False where matchMedia is missing (tests, old browsers).
 */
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

/** Breakpoints in px, matching Tailwind's sm, md and lg as used by this app (style guide section 7). */
export const BREAKPOINTS = { sm: 600, md: 900, lg: 1200 };

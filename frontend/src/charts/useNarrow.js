/**
 * Hook that reports whether the viewport is phone-sized (under 600 px) so charts can shorten
 * annotations that would otherwise collide with the axes (NFR006).
 */
import useMediaQuery from '../hooks/useMediaQuery.js';

/**
 * @returns {boolean} True below 600 px wide.
 */
export default function useNarrow() {
  return useMediaQuery('(max-width: 599px)');
}

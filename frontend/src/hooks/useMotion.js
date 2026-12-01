/**
 * Motion helpers (T17, NFR005). Every scripted animation in the app asks here first, so a visitor
 * whose system asks for reduced motion, and environments without matchMedia (Vitest's jsdom, old
 * browsers), get the final state straight away. CSS-only animations are switched off by the
 * reduced-motion rule in index.css instead.
 */
import useMediaQuery from './useMediaQuery.js';

/**
 * @returns {boolean} True when scripted animation may run right now (read once, outside React).
 */
export function motionAllowed() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Ease-out curve for counted figures: a quick start and a soft landing, close to the
 * --ease-out curve the CSS animations use.
 *
 * @param {number} t Progress from 0 to 1.
 * @returns {number} Eased progress from 0 to 1.
 */
export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

/**
 * React version of motionAllowed(): re-renders when the visitor changes the system setting.
 *
 * @returns {boolean} True when scripted animation may run.
 */
export default function useMotionAllowed() {
  const reduce = useMediaQuery('(prefers-reduced-motion: reduce)');
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !reduce;
}

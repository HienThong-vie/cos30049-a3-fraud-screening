/**
 * Lazy chart loading with working retry (P12, FR010).
 *
 * `React.lazy` remembers a failed import forever, so a Retry button that only re-renders would
 * show the same error. `lazyWithRetry` builds a new lazy component after every failure, so the
 * next render imports the file again. Chart pages import the ready-made components below; the
 * Plotly code (about 1.1 MB) lives in its own `plotly` chunk and is fetched only when one of them
 * renders, or earlier by `prefetchCharts` when the browser is idle.
 */
import { createElement, lazy } from 'react';

/** Reset functions of every lazy chart, called when a boundary's Retry is pressed. */
const resetters = new Set();

/**
 * Forget failed imports so the next render imports them again. ChartBoundary calls this from
 * its Retry button. Charts that loaded fine are left alone.
 */
export function resetFailedCharts() {
  resetters.forEach((reset) => reset());
}

/**
 * Wrap `React.lazy` so a failed import can be retried.
 *
 * @param {() => Promise<{default: import('react').ComponentType<any>}>} importer Dynamic import.
 * @returns {import('react').ComponentType<any>} A component that renders the lazy module.
 */
export function lazyWithRetry(importer) {
  let failed = false;
  /** @returns {import('react').LazyExoticComponent<any>} A fresh lazy component. */
  const make = () => lazy(() => importer().catch((error) => {
    failed = true; // keep the rejected component until Retry, so React does not loop on a dead chunk
    throw error;
  }));
  let Inner = make();
  resetters.add(() => {
    if (!failed) return;
    failed = false;
    Inner = make();
  });
  /** Render the current lazy component (the variable changes only after Retry). */
  const Wrapped = (props) => createElement(Inner, props);
  return Wrapped;
}

export const MonthlyChart = lazyWithRetry(() => import('./MonthlyChart.jsx'));
export const CategoryChart = lazyWithRetry(() => import('./CategoryChart.jsx'));
export const ScoreChart = lazyWithRetry(() => import('./ScoreChart.jsx'));
export const FactorChart = lazyWithRetry(() => import('./FactorChart.jsx'));

let prefetched = false;

/**
 * Warm the browser cache with the Plotly chunk so the first chart opens quickly. Safe to call
 * more than once; errors are ignored because the real render will retry and show its own error.
 */
export function prefetchCharts() {
  if (prefetched) return;
  prefetched = true;
  import('./Plot.js').catch(() => { prefetched = false; });
}

/**
 * Schedule `prefetchCharts` for when the browser is idle after the first paint.
 *
 * @returns {() => void} Cancels the scheduled prefetch.
 */
export function prefetchChartsWhenIdle() {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(prefetchCharts, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(prefetchCharts, 2000);
  return () => clearTimeout(id);
}

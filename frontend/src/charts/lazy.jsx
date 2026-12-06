/**
 * Lazy chart loading with working retry (P12, FR010).
 *
 * `React.lazy` remembers a failed import forever, so a Retry button that only re-renders would
 * show the same error. `lazyWithRetry` builds a new lazy component after every failure, so the
 * next render imports the file again. Chart pages import the ready-made components below; the
 * Plotly code (about 1.1 MB) lives in its own `plotly` chunk and is fetched only when one of them
 * renders. There is no idle prefetch: running the Plotly chunk is one long task (1.5 s on a
 * mid-range phone, P14), so it runs where a chart skeleton is already on screen, never as a freeze
 * on a page without charts.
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

/** Wrap `React.lazy` around a dynamic import so a failed import can be retried. */
export function lazyWithRetry(importer) {
  let failed = false;
  /** A fresh lazy component. */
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

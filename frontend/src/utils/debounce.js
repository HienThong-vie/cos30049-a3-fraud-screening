/**
 * Small debounce helper used by the chart wrapper (P12).
 */

/** Wait this long (ms) after the last container size change before asking Plotly to resize. */
export const RESIZE_DEBOUNCE_MS = 150;

/** Build a caller that runs `fn` only after `wait` ms without further calls; `cancel` drops a pending run. */
export function debounce(fn, wait) {
  let timer = null;
  return {
    call() {
      clearTimeout(timer);
      timer = setTimeout(() => { timer = null; fn(); }, wait);
    },
    cancel() {
      clearTimeout(timer);
      timer = null;
    },
  };
}

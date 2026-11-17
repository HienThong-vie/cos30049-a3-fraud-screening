/**
 * Shared Plotly wrapper for all four charts (P12, chart performance; FR007, NFR006).
 *
 * It does three things the bare `Plot` component does not:
 * - passes a `revision` that changes only when the data or layout object changes, so Plotly
 *   updates in place (Plotly.react) and never redraws for unrelated re-renders;
 * - resizes with a debounce when the container changes size (side panels, orientation), instead of
 *   on every pixel of a drag (window resizes are already debounced by Plotly's `responsive` config);
 * - keeps the `style` object stable so React does not see a new prop every render.
 * Callers memoise `data` and `layout` (see figures.js) so identity only changes with the data.
 */
import { useEffect, useMemo, useRef } from 'react';

import { RESIZE_DEBOUNCE_MS, debounce } from '../utils/debounce.js';
import Plot from './Plot.js';

/** Counter that hands out revision numbers (module level so every chart gets unique ones). */
let lastRevision = 0;

/**
 * @param {object} props
 * @param {object[]} props.data Plotly traces (memoised by the caller).
 * @param {object} props.layout Plotly layout (memoised by the caller).
 * @param {object} props.config Plotly config (use `plotConfig(name)`, which is cached).
 * @param {number} [props.height] Plot height in px.
 * @returns {JSX.Element} The plot, filling its container width.
 */
export default function ChartPlot({ data, layout, config, height = 300 }) {
  const wrapRef = useRef(null);
  const graphRef = useRef(null);
  // A new revision number only when the data or layout object is replaced.
  const revision = useMemo(() => ++lastRevision, [data, layout]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useMemo(() => ({ width: '100%', height }), [height]);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const resize = debounce(async () => {
      const graph = graphRef.current;
      if (!graph) return;
      // Imported on demand so this file never pulls Plotly into a chunk that does not need it.
      const { default: Plotly } = await import('plotly.js-basic-dist-min');
      Plotly.Plots.resize(graph);
    }, RESIZE_DEBOUNCE_MS);
    const observer = new ResizeObserver(resize.call);
    observer.observe(node);
    return () => { observer.disconnect(); resize.cancel(); };
  }, []);

  return (
    <div ref={wrapRef} style={{ width: '100%' }}>
      <Plot
        data={data}
        layout={layout}
        config={config}
        revision={revision}
        style={style}
        onInitialized={(_figure, graph) => { graphRef.current = graph; }}
        onUpdate={(_figure, graph) => { graphRef.current = graph; }}
      />
    </div>
  );
}

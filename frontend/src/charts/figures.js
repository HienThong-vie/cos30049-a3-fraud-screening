/**
 * Plotly figure builders for the score histogram (chart 3, T05) and the factor bar (chart 4, T11).
 * They are pure functions of the API data, so they can be unit tested without drawing anything.
 * Every value plotted comes from the responses (hard rule 5); no input values are used (OOS07).
 */
import { T } from '../theme/tokens.js';
import { binShares, budgetLabel, logShareAxis, markerHeights } from './chartData.js';
import { COLORS, axis, baseLayout } from './chartTheme.js';

/** Hatched slate fill used for the legitimate class (hatch = legitimate, style guide section 8). */
const HATCH = { color: T.line, line: { color: T.below.solid, width: 1 }, pattern: { shape: '/', fgcolor: T.below.solid, bgcolor: T.line, size: 5 } };

/**
 * Build the Plotly traces and layout for the score chart.
 *
 * @param {object} dist Score-distribution response.
 * @param {Array} items Newest-first history items (already capped).
 * @param {boolean} narrow True on phone widths: shorter threshold labels.
 * @returns {{traces: object[], layout: object}} Plot inputs.
 */
export function buildScoreFigure(dist, items, narrow) {
  const bins = binShares(dist);
  const ax = logShareAxis([...bins.fraud, ...bins.legit]);
  const edges = dist.bin_edges;
  const rangeText = bins.centres.map((c) => `${(c - bins.width / 2).toFixed(3)} to ${(c + bins.width / 2).toFixed(3)}`);

  const bar = (cls, name, share, marker) => ({
    type: 'bar', name, x: bins.centres, y: share, marker,
    customdata: rangeText.map((r, i) => [r, dist.classes[cls][i]]),
    hovertemplate: `Score %{customdata[0]}<br>${name}: %{y:.2%} of class (%{customdata[1]:,} cases)<extra></extra>`,
  });
  const traces = [
    bar('legit', 'Legitimate cases', bins.legit, HATCH),
    bar('fraud', 'Fraud cases', bins.fraud, { color: COLORS.fraud }),
  ];

  if (items.length) {
    const ys = markerHeights(items, bins.width);
    traces.push({
      type: 'scatter', mode: 'markers', name: 'Your scored cases', x: items.map((i) => i.score), y: ys, yaxis: 'y2',
      // The newest case is drawn larger so it is easy to find after a new score arrives.
      marker: { symbol: 'triangle-up', color: T.primary, size: items.map((_, i) => (i === 0 ? 14 : 10)), line: { color: '#FFFFFF', width: 1 } },
      customdata: items.map((i) => [i.label, new Date(i.scored_at).toLocaleTimeString(), budgetLabel(i.fpr_budget)]),
      hovertemplate: 'Model score %{x:.3f}<br>%{customdata[0]}<br>%{customdata[2]} budget, scored at %{customdata[1]}<extra></extra>',
    });
  } else {
    // An empty trace keeps the secondary axis valid when there are no cases yet.
    traces.push({ type: 'scatter', mode: 'markers', x: [], y: [], yaxis: 'y2', showlegend: false, hoverinfo: 'skip' });
  }

  const thresholds = Object.entries(dist.thresholds);
  const shapes = thresholds.map(([, t], i) => ({
    type: 'line', xref: 'x', yref: 'paper', x0: t.value, x1: t.value, y0: 0, y1: 1,
    line: { color: COLORS.reference, width: i === 0 ? 2 : 1.5, dash: i === 0 ? 'dash' : 'dot' },
  }));
  const annotations = thresholds.map(([budget, t], i) => ({
    xref: 'x', yref: 'paper', x: t.value, y: i === 0 ? 1 : 0.9, xanchor: 'left', yanchor: 'top', showarrow: false,
    xshift: 4, font: { size: 11, color: T.ink2 },
    text: narrow ? `${budgetLabel(budget)}: ${t.value.toFixed(3)}` : `${budgetLabel(budget)} budget: ${t.value.toFixed(3)}`,
  }));

  const layout = baseLayout({
    barmode: 'group', bargap: 0.1, margin: { l: 64, r: 16, t: 16, b: 56 },
    xaxis: axis('Model score (0 to 1)', { range: [edges[0], edges[edges.length - 1]], dtick: 0.1, tickformat: '.1f' }),
    yaxis: axis(narrow ? 'Share of class (%, log)' : 'Share of each class (%, log scale)', { type: 'log', range: ax.range, tickvals: ax.tickvals, ticktext: ax.ticktext }),
    yaxis2: { overlaying: 'y', range: [0, 1], visible: false, fixedrange: true },
    shapes, annotations, dragmode: 'zoom',
  });
  return { traces, layout };
}

/**
 * Build the Plotly traces and layout for the factor chart.
 *
 * @param {Array<{label:string,direction:string,contribution:number}>} sorted Factors, largest first.
 * @returns {{traces: object[], layout: object}} Plot inputs.
 */
export function buildFactorFigure(sorted) {
  const trace = (up) => {
    const rows = sorted.filter((f) => (f.direction === 'increases') === up);
    return {
      type: 'bar', orientation: 'h', name: up ? 'Raises the score' : 'Lowers the score',
      y: rows.map((f) => f.label), x: rows.map((f) => f.contribution),
      text: rows.map((f) => `${f.contribution > 0 ? '+' : ''}${f.contribution.toFixed(2)}`), textposition: 'outside', cliponaxis: false,
      marker: up
        ? { color: COLORS.fraud }
        : { color: T.line, line: { color: T.below.solid, width: 1 }, pattern: { shape: '/', fgcolor: T.below.solid, bgcolor: T.line, size: 5 } },
      hovertemplate: `%{y}<br>${up ? 'Raises' : 'Lowers'} the score by %{x:+.3f} (log-odds)<extra></extra>`,
    };
  };
  // Pad the x range on both sides so the "+0.55" / "-0.76" labels outside the bars stay inside the
  // plot area; without it, on a phone the labels of negative bars run into the field names.
  const values = sorted.map((f) => f.contribution);
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const pad = Math.max(0.15, (hi - lo) * 0.3);
  const layout = baseLayout({
    barmode: 'relative', height: Math.max(220, 120 + sorted.length * 30), margin: { l: 16, r: 16, t: 32, b: 56 },
    xaxis: axis('Contribution to model score (log-odds units)', {
      zeroline: true, zerolinewidth: 2, zerolinecolor: COLORS.reference, range: [lo < 0 ? lo - pad : 0, hi > 0 ? hi + pad : 0],
    }),
    // Largest factor on top; automargin makes room for long field labels.
    yaxis: { automargin: true, autorange: 'reversed', gridcolor: COLORS.grid, linecolor: T.lineStrong },
    legend: { orientation: 'h', y: -0.35, x: 0 },
  });
  return { traces: [trace(true), trace(false)].filter((t) => t.x.length), layout };
}


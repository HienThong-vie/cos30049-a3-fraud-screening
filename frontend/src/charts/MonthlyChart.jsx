/**
 * Chart 1 (T03): fraud rate by month as a line with a 95% Wilson band and application volume.
 *
 * Shows: how the fraud rate changes across months 0-7, with development months (0-5) and test
 * months (6-7) told apart by a shaded region, a label and a different marker shape.
 * Requirements: FR006, FR007, NFR005, NFR006. Rubric: charts (diversity, interactivity, clarity).
 * Data: GET /api/stats/monthly (aggregate counts from BAF Base; rates in percent).
 * Interactions: drag to zoom, shift-drag to pan, double-click to reset the view, hover tooltips,
 * legend toggles for rate, interval band and volume, PNG export from the modebar, table view.
 */
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import { useMemo } from 'react';

import { getMonthlyStats } from '../api/stats.js';
import { T } from '../theme/tokens.js';
import ChartPanel from './ChartPanel.jsx';
import { fmtCount, fmtPct, summariseMonthly } from './chartData.js';
import { COLORS, plotConfig, axis, baseLayout } from './chartTheme.js';
import Plot from './Plot.js';
import useNarrow from './useNarrow.js';
import useStatsQuery from './useStatsQuery.js';

/**
 * Build the Plotly traces and layout for the monthly chart.
 *
 * @param {{rows: Array, test_months: number[]}} data Monthly response.
 * @param {boolean} [narrow] True on phone widths: short period labels so they clear the right axis.
 * @returns {{traces: object[], layout: object}} Plot inputs.
 */
function buildMonthlyFigure(data, narrow = false) {
  const { rows } = data;
  const months = rows.map((r) => r.month);
  const isTest = (m) => m >= data.test_months[0];
  const hover = rows.map((r) => [r.n, r.frauds, r.ci_low, r.ci_high]);

  const traces = [
    {
      type: 'bar', name: 'Applications (count)', x: months, y: rows.map((r) => r.n), yaxis: 'y2',
      marker: { color: COLORS.volume }, hovertemplate: 'Month %{x}<br>Applications: %{y:,}<extra></extra>',
    },
    // The band is two stacked lines: the upper edge first, then the lower edge filled up to it.
    { type: 'scatter', mode: 'lines', x: months, y: rows.map((r) => r.ci_high), line: { width: 0 }, hoverinfo: 'skip', showlegend: false, legendgroup: 'ci' },
    {
      type: 'scatter', mode: 'lines', name: '95% interval', x: months, y: rows.map((r) => r.ci_low), line: { width: 0 },
      fill: 'tonexty', fillcolor: COLORS.band, hoverinfo: 'skip', legendgroup: 'ci',
    },
    {
      type: 'scatter', mode: 'lines+markers', name: 'Fraud rate (%)', x: months, y: rows.map((r) => r.rate),
      line: { color: COLORS.line, width: 2 },
      // Circles for development months, diamonds for test months: shape, not colour alone.
      marker: { color: COLORS.line, size: 8, symbol: months.map((m) => (isTest(m) ? 'diamond' : 'circle')) },
      customdata: hover,
      hovertemplate: 'Month %{x}<br>Fraud rate: %{y:.2f}%<br>95% interval: %{customdata[2]:.2f}% to %{customdata[3]:.2f}%'
        + '<br>Applications: %{customdata[0]:,}<br>Frauds: %{customdata[1]:,}<extra></extra>',
    },
  ];

  const first = data.test_months[0];
  const layout = baseLayout({
    xaxis: axis('Month (0 to 7)', { dtick: 1, range: [months[0] - 0.5, months[months.length - 1] + 0.5] }),
    yaxis: axis('Fraud rate (%)', { rangemode: 'tozero', ticksuffix: '%' }),
    yaxis2: { title: { text: narrow ? 'Count' : 'Applications (count)', standoff: 8 }, overlaying: 'y', side: 'right', showgrid: false, rangemode: 'tozero', tickformat: narrow ? '.2s' : ',d' },
    shapes: [{
      type: 'rect', xref: 'x', yref: 'paper', x0: first - 0.5, x1: months[months.length - 1] + 0.5, y0: 0, y1: 1,
      fillcolor: COLORS.shade, line: { width: 0 }, layer: 'below',
    }],
    annotations: [
      { xref: 'x', yref: 'paper', x: first - 0.45, y: 1, xanchor: 'left', yanchor: 'top', showarrow: false, text: narrow ? 'Test' : 'Test months', font: { size: 11, color: T.ink3 } },
      { xref: 'x', yref: 'paper', x: months[0] - 0.45, y: 1, xanchor: 'left', yanchor: 'top', showarrow: false, text: narrow ? 'Dev.' : 'Development months', font: { size: 11, color: T.ink3 } },
    ],
    dragmode: 'zoom',
  });
  return { traces, layout };
}

/**
 * @returns {JSX.Element} The monthly fraud-rate panel, fetching its own data.
 */
export default function MonthlyChart() {
  const { status, data, retry } = useStatsQuery(getMonthlyStats);
  const narrow = useNarrow();
  const figure = useMemo(() => (data ? buildMonthlyFigure(data, narrow) : null), [data, narrow]);
  const summary = useMemo(() => (data ? summariseMonthly(data.rows, data.test_months) : ''), [data]);

  const table = data && (
    <TableContainer>
      <Table size="small" aria-label="Fraud rate by month">
        <TableHead>
          <TableRow>
            {['Month', 'Period', 'Applications', 'Frauds', 'Fraud rate', '95% interval'].map((h) => <TableCell key={h}>{h}</TableCell>)}
          </TableRow>
        </TableHead>
        <TableBody>
          {data.rows.map((r) => (
            <TableRow key={r.month}>
              <TableCell>{r.month}</TableCell>
              <TableCell>{r.month >= data.test_months[0] ? 'Test' : 'Development'}</TableCell>
              <TableCell>{fmtCount(r.n)}</TableCell>
              <TableCell>{fmtCount(r.frauds)}</TableCell>
              <TableCell>{fmtPct(r.rate)}</TableCell>
              <TableCell>{fmtPct(r.ci_low)} to {fmtPct(r.ci_high)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );

  return (
    <ChartPanel
      exportName="monthly-rate"
      title="Fraud rate by month"
      question="Is fraud rising or falling over time?"
      status={status}
      empty={Boolean(data) && data.rows.length === 0}
      emptyText="No monthly data is available."
      onRetry={retry}
      summary={summary}
      caption="How to read: the line is the share of applications that were fraud each month; the band is its 95% interval; bars show how many applications there were. Drag to zoom, double-click to reset."
      source={data ? `${data.source}, synthetic BAF data, ${data.ci} interval` : 'BAF Base, synthetic data'}
      chart={figure && (
        <Box sx={{ width: '100%' }}>
          <Plot data={figure.traces} layout={figure.layout} config={plotConfig('monthly-rate')} useResizeHandler style={{ width: '100%', height: 300 }} />
        </Box>
      )}
      table={table}
    />
  );
}

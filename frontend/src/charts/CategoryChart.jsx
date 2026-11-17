/**
 * Chart 2 (T04): fraud rate by group (bar) with a feature selector, a month range and Reset.
 *
 * Shows: which groups of one feature carry more fraud than the overall rate, with 95% interval
 * error bars and counts in the tooltip. Defaults: payment_type, months 0-5 (the A2 view).
 * Requirements: FR006, FR007, FR008, FR009, NFR005, NFR006. Rubric: charts (interactivity,
 * clarity), front-end/back-end communication.
 * Data: GET /api/stats/category?feature=...&months=a-b (the server sums the chosen months).
 * Interactions: feature select, month-range slider (commits on release or key press, debounced,
 * stale requests cancelled), Reset, hover tooltips, PNG export, table view. No page reload.
 */
import {
  Box, Button, MenuItem, Slider, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Typography,
} from '@mui/material';
import { useCallback, useMemo, useState } from 'react';

import { getCategoryStats } from '../api/stats.js';
import { T } from '../theme/tokens.js';
import ChartPanel from './ChartPanel.jsx';
import {
  DEFAULT_FEATURE, DEFAULT_MONTHS, fmtCount, fmtPct, levelLabel, sortByRate, summariseCategory,
} from './chartData.js';
import { COLORS, plotConfig, axis, baseLayout } from './chartTheme.js';
import Plot from './Plot.js';
import useStatsQuery from './useStatsQuery.js';

const MONTH_MARKS = [
  { value: 0, label: '0' }, { value: 1, label: '1' }, { value: 2, label: '2' }, { value: 3, label: '3' },
  { value: 4, label: '4' }, { value: 5, label: '5' }, { value: 6, label: '6' }, { value: 7, label: '7' },
];

/**
 * Build the Plotly traces and layout for the category chart (horizontal bars, highest on top).
 *
 * @param {object} data Category response.
 * @param {string} kind Feature kind, used for level labels.
 * @param {string} featureLabel Axis title for the groups.
 * @returns {{traces: object[], layout: object}} Plot inputs.
 */
function buildCategoryFigure(data, kind, featureLabel) {
  const rows = sortByRate(data.levels);
  const labels = rows.map((r) => levelLabel(r.level, kind));
  const overall = data.overall.rate;
  const traces = [
    {
      type: 'bar', orientation: 'h', name: 'Fraud rate (%) with 95% interval', y: labels, x: rows.map((r) => r.rate),
      marker: { color: COLORS.fraud },
      error_x: {
        type: 'data', symmetric: false, color: T.ink2, thickness: 1.5, width: 4,
        array: rows.map((r) => r.ci_high - r.rate), arrayminus: rows.map((r) => r.rate - r.ci_low),
      },
      customdata: rows.map((r) => [r.n, r.frauds, r.ci_low, r.ci_high]),
      hovertemplate: '%{y}<br>Fraud rate: %{x:.2f}%<br>95% interval: %{customdata[2]:.2f}% to %{customdata[3]:.2f}%'
        + '<br>Applications: %{customdata[0]:,}<br>Frauds: %{customdata[1]:,}<extra></extra>',
    },
    // Empty trace so the dashed reference line has a legend entry.
    { type: 'scatter', mode: 'lines', name: `Overall rate ${fmtPct(overall)}`, x: [null], y: [null], line: { color: COLORS.reference, dash: 'dash', width: 1.5 } },
  ];
  const layout = baseLayout({
    height: Math.max(260, 70 + rows.length * 30),
    margin: { l: 96, r: 24, t: 16, b: 64 },
    xaxis: axis('Fraud rate (%)', { rangemode: 'tozero', ticksuffix: '%' }),
    yaxis: axis(featureLabel, { type: 'category', autorange: 'reversed', automargin: true, showgrid: false }),
    shapes: [{ type: 'line', xref: 'x', yref: 'paper', x0: overall, x1: overall, y0: 0, y1: 1, line: { color: COLORS.reference, dash: 'dash', width: 1.5 } }],
    dragmode: false,
  });
  return { traces, layout };
}

/**
 * @returns {JSX.Element} The category panel with its own filter controls.
 */
export default function CategoryChart() {
  const [feature, setFeature] = useState(DEFAULT_FEATURE);
  const [months, setMonths] = useState(DEFAULT_MONTHS);       // committed range, drives the request
  const [draft, setDraft] = useState(DEFAULT_MONTHS);         // slider position while dragging
  const [features, setFeatures] = useState([]);               // list from the API, kept across refetches

  const fetcher = useCallback(async ({ signal }) => {
    const data = await getCategoryStats({ feature, months, signal });
    setFeatures(data.features);
    return data;
  }, [feature, months]);
  const { status, data, retry } = useStatsQuery(fetcher, 200);

  const meta = features.find((f) => f.name === (data?.feature ?? feature));
  const featureLabel = meta?.label ?? feature;
  const kind = meta?.kind ?? 'category';
  const isDefault = feature === DEFAULT_FEATURE && months[0] === DEFAULT_MONTHS[0] && months[1] === DEFAULT_MONTHS[1];

  /** Restore the default feature and month range without reloading the page. */
  const reset = useCallback(() => {
    setFeature(DEFAULT_FEATURE);
    setMonths(DEFAULT_MONTHS);
    setDraft(DEFAULT_MONTHS);
  }, []);

  const figure = useMemo(() => (data?.levels?.length ? buildCategoryFigure(data, kind, featureLabel) : null), [data, kind, featureLabel]);
  const summary = useMemo(() => (data?.levels?.length ? summariseCategory(data, featureLabel, kind) : ''), [data, kind, featureLabel]);
  const rows = useMemo(() => (data?.levels ? sortByRate(data.levels) : []), [data]);

  const controls = (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'flex-end' }}>
      <TextField select size="small" label="Group by" value={feature} onChange={(e) => setFeature(e.target.value)}
        sx={{ minWidth: { xs: '100%', sm: 220 } }} disabled={features.length === 0 && status === 'loading'}>
        {(features.length ? features : [{ name: DEFAULT_FEATURE, label: DEFAULT_FEATURE }]).map((f) => (
          <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>
        ))}
      </TextField>
      <Box sx={{ flex: '1 1 220px', minWidth: 0, px: 1.5 }}>
        <Typography variant="body2" sx={{ color: T.ink2 }}>
          Months {draft[0]} to {draft[1]}
        </Typography>
        <Slider
          value={draft} min={0} max={7} step={1} marks={MONTH_MARKS} disableSwap
          onChange={(_, v) => setDraft(v)} onChangeCommitted={(_, v) => setMonths(v)}
          getAriaLabel={(i) => (i === 0 ? 'First month' : 'Last month')}
          getAriaValueText={(v) => `Month ${v}`}
        />
      </Box>
      <Button variant="outlined" size="small" onClick={reset} disabled={isDefault}>Reset</Button>
    </Box>
  );

  const table = data?.levels && (
    <TableContainer>
      <Table size="small" aria-label={`Fraud rate by ${featureLabel}`}>
        <TableHead>
          <TableRow>
            {[featureLabel, 'Applications', 'Frauds', 'Fraud rate', '95% interval'].map((h) => <TableCell key={h}>{h}</TableCell>)}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={String(r.level)}>
              <TableCell>{levelLabel(r.level, kind)}</TableCell>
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
      exportName="category-rate"
      title="Fraud rate by group"
      question="Which groups carry more fraud than average?"
      status={status}
      empty={Boolean(data) && !(data.levels?.length)}
      emptyText="No data for this selection. No applications match these months and this group."
      onEmptyAction={reset}
      emptyActionLabel="Reset filters"
      onRetry={retry}
      controls={(
        <>
          {controls}
          <Typography role="status" variant="body2" sx={{ mt: 1, color: T.ink3 }}>
            {data?.overall ? `Months ${data.months[0]} to ${data.months[1]}: ${fmtCount(data.overall.n)} applications.` : ' '}
          </Typography>
        </>
      )}
      summary={summary}
      caption="How to read: each bar is the share of applications in that group that were fraud; whiskers are the 95% interval; the dashed line is the overall rate for the same months."
      source="BAF Base (Jesus et al., 2022), synthetic data, 95% Wilson interval"
      chart={figure && (
        <Box sx={{ width: '100%' }}>
          <Plot data={figure.traces} layout={figure.layout} config={plotConfig('category-rate')} useResizeHandler style={{ width: '100%', height: figure.layout.height }} />
        </Box>
      )}
      table={table}
    />
  );
}

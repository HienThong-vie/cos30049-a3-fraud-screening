/**
 * Chart 2 (T04, T21): fraud rate by group as a dot plot, with a feature selector, a month range
 * and Reset.
 *
 * Shows: which groups of one feature carry more fraud than the overall rate, with 95% interval
 * whiskers and counts in the tooltip. Why dots, not bars: each value is a rate with an interval,
 * and a dot puts the eye on the estimate and its whiskers rather than on a bar's area from zero.
 * It also gives the page a third chart type beside the monthly line and the score histogram. Defaults: payment_type, months 0-5 (the A2 view).
 * Requirements: FR006, FR007, FR008, FR009, NFR005, NFR006. Rubric: charts (interactivity,
 * clarity), front-end/back-end communication.
 * Data: GET /api/stats/category?feature=...&months=a-b (the server sums the chosen months).
 * Interactions: feature select, month-range slider (commits on release or key press, debounced,
 * stale requests cancelled), Reset, hover tooltips, PNG export, table view. No page reload.
 */
import { RotateCcw } from '@/components/icons.js';
import { useCallback, useMemo, useState } from 'react';

import { Button } from '../components/ui/button.jsx';
import { Field, FieldLabel } from '../components/ui/field.jsx';
import { NativeSelect, NativeSelectOption } from '../components/ui/native-select.jsx';
import { Slider } from '../components/ui/slider.jsx';

import { getCategoryStats } from '../api/stats.js';
import { T } from '../theme/tokens.js';
import ChartPanel from './ChartPanel.jsx';
import {
  DEFAULT_FEATURE, DEFAULT_MONTHS, fmtCount, fmtPct, levelLabel, sortByRate, summariseCategory,
} from './chartData.js';
import { COLORS, plotConfig, axis, baseLayout } from './chartTheme.js';
import ChartPlot from './ChartPlot.jsx';
import DataTable from './DataTable.jsx';
import useStatsQuery from './useStatsQuery.js';

/** Month tick labels under the range slider. */
const MONTH_MARKS = [0, 1, 2, 3, 4, 5, 6, 7];

/** Traces and layout for the category chart (one dot per group, highest on top). */
function buildCategoryFigure(data, kind, featureLabel) {
  const rows = sortByRate(data.levels);
  const labels = rows.map((r) => levelLabel(r.level, kind));
  const overall = data.overall.rate;
  const traces = [
    {
      type: 'scatter', mode: 'markers', name: 'Fraud rate (%) with 95% interval', y: labels, x: rows.map((r) => r.rate),
      marker: { color: COLORS.fraud, size: 11, line: { color: T.surface, width: 1.5 } },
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

/** The category panel with its own filter controls. */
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
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <Field className="w-full sm:w-56">
          <FieldLabel htmlFor="category-feature" className="text-ui">Group by</FieldLabel>
          <NativeSelect
            id="category-feature"
            size="sm"
            value={feature}
            onChange={(e) => setFeature(e.target.value)}
            disabled={features.length === 0 && status === 'loading'}
          >
            {(features.length ? features : [{ name: DEFAULT_FEATURE, label: DEFAULT_FEATURE }]).map((f) => (
              <NativeSelectOption key={f.name} value={f.name}>{f.label}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-2">
          <p className="text-ui font-medium">
            Months <span className="font-mono">{draft[0]}</span> to <span className="font-mono">{draft[1]}</span>
          </p>
          <Slider
            value={draft}
            min={0}
            max={7}
            step={1}
            minStepsBetweenThumbs={0}
            onValueChange={setDraft}
            // Commit on release or key press, so dragging does not send a request per step.
            onValueCommit={setMonths}
            thumbLabels={['First month', 'Last month']}
          />
          <div aria-hidden className="flex justify-between font-mono text-2xs text-muted-foreground">
            {MONTH_MARKS.map((m) => <span key={m}>{m}</span>)}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={reset} disabled={isDefault}>
          <RotateCcw data-icon="inline-start" aria-hidden />
          Reset
        </Button>
      </div>
      <p role="status" className="text-xs text-muted-foreground">
        {data?.overall ? `Months ${data.months[0]} to ${data.months[1]}: ${fmtCount(data.overall.n)} applications.` : ' '}
      </p>
    </div>
  );

  const table = data?.levels && (
    <DataTable
      label={`Fraud rate by ${featureLabel}`}
      heads={[featureLabel, 'Applications', 'Frauds', 'Fraud rate', '95% interval']}
      figuresFrom={1}
      rows={rows.map((r) => ({
        key: String(r.level),
        cells: [levelLabel(r.level, kind), fmtCount(r.n), fmtCount(r.frauds), fmtPct(r.rate), `${fmtPct(r.ci_low)} to ${fmtPct(r.ci_high)}`],
      }))}
    />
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
      controls={controls}
      summary={summary}
      caption="How to read: each dot is the share of applications in that group that were fraud; whiskers are the 95% interval; the dashed line is the overall rate for the same months."
      source="BAF Base (Jesus et al., 2022), synthetic data, 95% Wilson interval"
      chart={figure && (
        <ChartPlot data={figure.traces} layout={figure.layout} config={plotConfig('category-rate')} height={figure.layout.height} />
      )}
      table={table}
    />
  );
}

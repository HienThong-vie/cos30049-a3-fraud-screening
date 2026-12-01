/**
 * Shared panel frame for a chart: title, question, optional controls, a chart / table toggle,
 * a text summary, a how-to-read caption, a source note, and the loading, empty and error states
 * (FR007, FR010, NFR005). Chart components pass in the plot and the table as children.
 */
import { CircleAlert, RotateCw, SearchX, Table2, ChartColumn } from '@/components/icons.js';
import { useId, useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import { Alert, AlertAction, AlertDescription } from '../components/ui/alert.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../components/ui/card.jsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from '../components/ui/empty.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import DownloadPngButton from './DownloadPngButton.jsx';

/**
 * @param {object} props
 * @param {string} props.title Panel heading (h2).
 * @param {string} props.question One-line question the chart answers.
 * @param {'loading'|'refreshing'|'success'|'error'} props.status Request state.
 * @param {boolean} [props.empty] True when the request worked but there is nothing to draw.
 * @param {string} [props.emptyText] Message for the empty state.
 * @param {() => void} props.onRetry Called by the Retry button of the error state.
 * @param {() => void} [props.onEmptyAction] Called by the empty-state action (for example Reset).
 * @param {string} [props.emptyActionLabel] Label of the empty-state action.
 * @param {string} props.summary Text summary of the chart, built from the data.
 * @param {string} props.caption One-line "how to read" note.
 * @param {string} props.source Data source note.
 * @param {import('react').ReactNode} [props.controls] Filter controls shown above the chart.
 * @param {import('react').ReactNode} props.chart The plot.
 * @param {import('react').ReactNode} props.table The same data as an HTML table.
 * @param {string} [props.exportName] Short name for the PNG file; adds a "Download PNG" button (T06).
 * @returns {JSX.Element} The chart panel.
 */
export default function ChartPanel({
  title, question, status, empty = false, emptyText = 'No data for this selection.', onRetry,
  onEmptyAction, emptyActionLabel, summary, caption, source, controls, chart, table, exportName,
}) {
  const [showTable, setShowTable] = useState(false);
  const uid = useId();
  const panelRef = useRef(null);
  const summaryId = `${uid}-summary`;
  const headingId = `${uid}-title`;
  const loading = status === 'loading';
  const ready = status === 'success' || status === 'refreshing';

  let body;
  if (status === 'error') {
    body = (
      <Alert variant="destructive">
        <CircleAlert aria-hidden />
        <AlertDescription><p>This chart could not be loaded. Check that the service is running, then retry.</p></AlertDescription>
        <AlertAction>
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RotateCw data-icon="inline-start" aria-hidden />
            Retry
          </Button>
        </AlertAction>
      </Alert>
    );
  } else if (loading) {
    body = <Skeleton aria-label={`Loading ${title}`} className="h-[300px] rounded-md" />;
  } else if (empty) {
    body = (
      <Empty role="status" className="min-h-[220px] border border-dashed p-6 md:p-6">
        <EmptyHeader>
          <EmptyMedia variant="icon"><SearchX aria-hidden /></EmptyMedia>
          <EmptyDescription className="text-ink-2">{emptyText}</EmptyDescription>
        </EmptyHeader>
        {onEmptyAction && (
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={onEmptyAction}>{emptyActionLabel}</Button>
          </EmptyContent>
        )}
      </Empty>
    );
  } else {
    body = (
      <div className={cn('transition-opacity duration-150', status === 'refreshing' && 'opacity-60')}>
        {showTable ? table : (
          // role="figure", not "img": Plotly's modebar holds buttons, and interactive children
          // inside role="img" fail axe "nested-interactive". The name is the title; the text
          // summary is attached through aria-describedby so it is still announced.
          <div role="figure" aria-label={title} aria-describedby={summaryId}>{chart}</div>
        )}
      </div>
    );
  }

  const canToggle = ready && !empty;
  return (
    <Card ref={panelRef} role="region" aria-labelledby={headingId} className="min-w-0">
      <CardHeader>
        <CardTitle id={headingId} role="heading" aria-level={3} className="text-lg tracking-[-0.01em]">{title}</CardTitle>
        <CardDescription>{question}</CardDescription>
        {canToggle && (
          <CardAction className="flex flex-wrap justify-end gap-1.5">
            {exportName && !showTable && <DownloadPngButton containerRef={panelRef} name={exportName} />}
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={showTable}
              onClick={() => setShowTable((v) => !v)}
              // Accessible name starts with the visible text (WCAG 2.5.3 label in name).
              aria-label={`${showTable ? 'View as chart' : 'View as table'}: ${title}`}
            >
              {showTable ? <ChartColumn data-icon="inline-start" aria-hidden /> : <Table2 data-icon="inline-start" aria-hidden />}
              {showTable ? 'View as chart' : 'View as table'}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {controls}
        {body}
        {canToggle && <p id={summaryId} className="text-ui text-ink-2">{summary}</p>}
      </CardContent>
      <CardFooter className="flex-col items-start gap-0.5 border-t text-xs text-muted-foreground">
        <p>{caption}</p>
        <p>Source: {source}</p>
      </CardFooter>
    </Card>
  );
}

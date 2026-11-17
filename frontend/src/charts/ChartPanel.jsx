/**
 * Shared panel frame for a chart: title, question, optional controls, a chart / table toggle,
 * a text summary, a how-to-read caption, a source note, and the loading, empty and error states
 * (FR007, FR010, NFR005). Chart components pass in the plot and the table as children.
 */
import { Alert, Box, Button, Paper, Skeleton, Typography } from '@mui/material';
import { useId, useRef, useState } from 'react';

import { T } from '../theme/tokens.js';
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
  const loading = status === 'loading';
  const ready = status === 'success' || status === 'refreshing';

  let body;
  if (status === 'error') {
    body = (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={onRetry}>Retry</Button>}>
        This chart could not be loaded. Check that the service is running, then retry.
      </Alert>
    );
  } else if (loading) {
    body = <Skeleton variant="rounded" height={300} aria-label={`Loading ${title}`} />;
  } else if (empty) {
    body = (
      <Alert severity="info" action={onEmptyAction && (
        <Button color="inherit" size="small" onClick={onEmptyAction}>{emptyActionLabel}</Button>
      )}>
        {emptyText}
      </Alert>
    );
  } else {
    body = (
      <Box sx={{ opacity: status === 'refreshing' ? 0.6 : 1, transition: 'opacity 120ms' }}>
        {showTable ? table : (
          // role="figure", not "img": Plotly's modebar holds buttons, and interactive children
          // inside role="img" fail axe "nested-interactive". The name is the title; the text
          // summary is attached through aria-describedby so it is still announced.
          <div role="figure" aria-label={title} aria-describedby={summaryId}>{chart}</div>
        )}
      </Box>
    );
  }

  const canToggle = ready && !empty;
  return (
    <Paper ref={panelRef} component="section" aria-label={title} sx={{ p: { xs: 2, sm: 2.5 }, border: `1px solid ${T.line}`, borderRadius: 2, minWidth: 0 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h2" component="h2">{title}</Typography>
          <Typography variant="body2" sx={{ color: T.ink3, mt: 0.5 }}>{question}</Typography>
        </Box>
        {canToggle && (
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {exportName && !showTable && <DownloadPngButton containerRef={panelRef} name={exportName} />}
            <Button size="small" variant="outlined" aria-pressed={showTable} onClick={() => setShowTable((v) => !v)}
            // Accessible name starts with the visible text (WCAG 2.5.3 label in name).
            aria-label={`${showTable ? 'View as chart' : 'View as table'}: ${title}`}>
            {showTable ? 'View as chart' : 'View as table'}
          </Button>
          </Box>
        )}
      </Box>
      {controls && <Box sx={{ mt: 1.5 }}>{controls}</Box>}
      <Box sx={{ mt: 1.5 }}>{body}</Box>
      {canToggle && (
        <Typography id={summaryId} variant="body2" sx={{ mt: 1, color: T.ink2 }}>{summary}</Typography>
      )}
      <Typography variant="caption" component="p" sx={{ mt: 0.5, color: T.ink3 }}>{caption}</Typography>
      <Typography variant="caption" component="p" sx={{ color: T.ink3 }}>Source: {source}</Typography>
    </Paper>
  );
}

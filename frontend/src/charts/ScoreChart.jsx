/**
 * Chart 3 (T05): where a case sits against known test cases, with live predictions.
 *
 * Shows: the model-score distribution of the test sample as pre-binned bars for fraud and
 * legitimate cases (each as a share of its own class, log axis), dashed lines at the 5% and 1%
 * review thresholds, and this session's scored cases as navy triangle markers.
 * Requirements: FR007, FR009, FR004/FR005 context, NFR005, NFR006. Rubric: charts (diversity,
 * interactivity), real-time updates.
 * Data: GET /api/stats/score_distribution (aggregate counts from the A2 test sample, months 6-7,
 * exploratory) and GET /api/predictions (in-memory history: score, label, time; no input values).
 * Interactions: hover (bin range and share, or case score, label and time), zoom and pan,
 * legend toggles, PNG export, table view. Markers refresh when this tab records a prediction and
 * every 10 s while the page is visible (polling stops when hidden); capped at 50 markers.
 */
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { useMemo } from 'react';

import { getScoreDistribution } from '../api/stats.js';
import { T } from '../theme/tokens.js';
import ChartPanel from './ChartPanel.jsx';
import { budgetLabel, fmtCount, summariseScores } from './chartData.js';
import { plotConfig } from './chartTheme.js';
import { buildScoreFigure } from './figures.js';
import Plot from './Plot.js';
import useNarrow from './useNarrow.js';
import usePredictionFeed from './usePredictionFeed.js';
import useStatsQuery from './useStatsQuery.js';

/** Most live markers drawn at once (keeps the plot readable and fast). */
const MAX_MARKERS = 50;

/**
 * @returns {JSX.Element} The score-distribution panel, fetching its own data and the live history.
 */
export default function ScoreChart() {
  const { status, data, retry } = useStatsQuery(getScoreDistribution);
  const feed = usePredictionFeed({ limit: MAX_MARKERS });
  const narrow = useNarrow();
  const items = useMemo(() => feed.items.slice(0, MAX_MARKERS), [feed.items]);

  const figure = useMemo(() => (data ? buildScoreFigure(data, items, narrow) : null), [data, items, narrow]);
  const summary = useMemo(() => (data ? summariseScores(data, items) : ''), [data, items]);

  const table = data && (
    <Box>
      <TableContainer sx={{ maxHeight: 320 }}>
        <Table size="small" stickyHeader aria-label="Model score distribution">
          <TableHead>
            <TableRow>
              {['Score range', 'Fraud cases', 'Legitimate cases'].map((h) => <TableCell key={h}>{h}</TableCell>)}
            </TableRow>
          </TableHead>
          <TableBody>
            {data.classes.fraud.map((f, i) => (
              <TableRow key={data.bin_edges[i]}>
                <TableCell>{data.bin_edges[i].toFixed(3)} to {data.bin_edges[i + 1].toFixed(3)}</TableCell>
                <TableCell>{fmtCount(f)}</TableCell>
                <TableCell>{fmtCount(data.classes.legit[i])}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="subtitle2" component="h3" sx={{ mt: 2 }}>Your scored cases</Typography>
      {items.length === 0 ? (
        <Typography variant="body2" sx={{ color: T.ink3 }}>No cases scored yet in this session.</Typography>
      ) : (
        <TableContainer sx={{ maxHeight: 240 }}>
          <Table size="small" stickyHeader aria-label="Your scored cases">
            <TableHead>
              <TableRow>{['Scored at', 'Model score', 'Budget', 'Label'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
            </TableHead>
            <TableBody>
              {items.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>{new Date(i.scored_at).toLocaleTimeString()}</TableCell>
                  <TableCell>{i.score.toFixed(3)}</TableCell>
                  <TableCell>{budgetLabel(i.fpr_budget)}</TableCell>
                  <TableCell>{i.label}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );

  return (
    <ChartPanel
      exportName="score-distribution"
      title="Where a case sits"
      question="Where does a scored case fall against known fraud and legitimate cases?"
      status={status}
      empty={Boolean(data) && data.bin_edges.length < 2}
      emptyText="No score distribution is available."
      onRetry={retry}
      summary={summary}
      caption="How to read: bars show how model scores spread across fraud and legitimate test cases (each as a share of its own class). Dashed lines mark the review thresholds; triangles are cases you scored, updating live."
      source={data ? `${data.source}; ${fmtCount(data.sample_rows)} test cases (exploratory), synthetic BAF data` : 'BAF Base, synthetic data'}
      chart={figure && (
        <Box sx={{ width: '100%' }}>
          <Plot data={figure.traces} layout={figure.layout} config={plotConfig('score-distribution')} useResizeHandler style={{ width: '100%', height: 300 }} />
        </Box>
      )}
      table={table}
    />
  );
}

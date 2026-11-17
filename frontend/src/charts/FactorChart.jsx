/**
 * Chart 4 (T11): "why this score", the factors that pushed one case's model score up or down.
 *
 * Shows: a horizontal bar per factor, largest first. Factors that raise the score are solid
 * ochre to the right of zero; factors that lower it are slate with a diagonal hatch to the left.
 * Direction is also written in a text summary, and a table view lists the same rows.
 * Requirements: FR005, FR007, OOS07 (only model inputs appear; never age, income or employment),
 * NFR005. Rubric: charts (diversity, clarity), UX.
 * Data: the `factors` array of the POST /api/predict response (field label, direction and
 * contribution in log-odds units); no extra request.
 * Interactions: hover detail, PNG export from the modebar, "View as table".
 */
import { Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { useId, useMemo, useRef, useState } from 'react';

import { MONO, T } from '../theme/tokens.js';
import DownloadPngButton from './DownloadPngButton.jsx';
import { sortFactors, summariseFactors } from './chartData.js';
import { plotConfig } from './chartTheme.js';
import { buildFactorFigure } from './figures.js';
import ChartPlot from './ChartPlot.jsx';

/**
 * Plot plus text summary and table toggle for one case's factors. The caller supplies the error
 * boundary and Suspense fallback (ResultPage), so none is added here.
 *
 * @param {object} props
 * @param {Array<{field:string,label:string,direction:string,contribution:number}>} props.factors Factors from the predict response.
 * @returns {JSX.Element} The chart block (meant to sit inside the "Why this score" panel).
 */
export default function FactorChart({ factors }) {
  const [showTable, setShowTable] = useState(false);
  const summaryId = useId();
  const boxRef = useRef(null);
  const sorted = useMemo(() => sortFactors(factors), [factors]);
  const figure = useMemo(() => buildFactorFigure(sorted), [sorted]);
  const summary = useMemo(() => summariseFactors(sorted), [sorted]);

  if (sorted.length === 0) {
    return <Typography variant="body2" role="status" sx={{ color: T.ink3, mt: 1 }}>No factors to chart for this case.</Typography>;
  }
  return (
    <Box ref={boxRef} sx={{ mt: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap' }}>
        {!showTable && <DownloadPngButton containerRef={boxRef} name="why-this-score" />}
        <Button size="small" variant="outlined" aria-pressed={showTable} onClick={() => setShowTable((v) => !v)}
          aria-label={`${showTable ? 'View as chart' : 'View as table'}: Why this score`}>
          {showTable ? 'View as chart' : 'View as table'}
        </Button>
      </Box>
      {showTable ? (
        <TableContainer sx={{ mt: 1 }}>
          <Table size="small" aria-label="Factor contributions">
            <TableHead>
              <TableRow>{['Factor', 'Direction', 'Contribution (log-odds)'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
            </TableHead>
            <TableBody>
              {sorted.map((f) => (
                <TableRow key={f.field}>
                  <TableCell>{f.label}</TableCell>
                  <TableCell>{f.direction === 'increases' ? 'Raises the score' : 'Lowers the score'}</TableCell>
                  <TableCell sx={{ fontFamily: MONO }}>{f.contribution > 0 ? '+' : ''}{f.contribution.toFixed(3)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        // role="figure", not "img": the Plotly modebar buttons would be nested interactive
        // content inside an image role (axe nested-interactive). The summary is the description.
        <div role="figure" aria-label="Why this score: factor contributions" aria-describedby={summaryId}>
          <ChartPlot data={figure.traces} layout={figure.layout} config={plotConfig('why-this-score')} height={figure.layout.height} />
        </div>
      )}
      <Typography id={summaryId} variant="body2" sx={{ color: T.ink2, mt: 1 }}>{summary}</Typography>
      <Typography variant="caption" component="p" sx={{ color: T.ink3, mt: 0.5 }}>
        How to read: bars to the right raise this case&apos;s model score, bars to the left lower it. Values are contributions in log-odds units.
      </Typography>
    </Box>
  );
}

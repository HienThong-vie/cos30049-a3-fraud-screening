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
import { ChartColumn, Table2 } from '@/components/icons.js';
import { useId, useMemo, useRef, useState } from 'react';

import { Button } from '../components/ui/button.jsx';
import DataTable from './DataTable.jsx';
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
    return <p role="status" className="text-ui text-muted-foreground">No factors to chart for this case.</p>;
  }
  return (
    <div ref={boxRef} className="flex flex-col gap-2">
      <div className="flex flex-wrap justify-end gap-1.5">
        {!showTable && <DownloadPngButton containerRef={boxRef} name="why-this-score" />}
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={showTable}
          onClick={() => setShowTable((v) => !v)}
          aria-label={`${showTable ? 'View as chart' : 'View as table'}: Why this score`}
        >
          {showTable ? <ChartColumn data-icon="inline-start" aria-hidden /> : <Table2 data-icon="inline-start" aria-hidden />}
          {showTable ? 'View as chart' : 'View as table'}
        </Button>
      </div>
      {showTable ? (
        <DataTable
          label="Factor contributions"
          heads={['Factor', 'Direction', 'Contribution (log-odds)']}
          figuresFrom={2}
          rows={sorted.map((f) => ({
            key: f.field,
            cells: [f.label, f.direction === 'increases' ? 'Raises the score' : 'Lowers the score', `${f.contribution > 0 ? '+' : ''}${f.contribution.toFixed(3)}`],
          }))}
        />
      ) : (
        // role="figure", not "img": the Plotly modebar buttons would be nested interactive
        // content inside an image role (axe nested-interactive). The summary is the description.
        <div role="figure" aria-label="Why this score: factor contributions" aria-describedby={summaryId}>
          <ChartPlot data={figure.traces} layout={figure.layout} config={plotConfig('why-this-score')} height={figure.layout.height} />
        </div>
      )}
      <p id={summaryId} className="text-ui text-ink-2">{summary}</p>
      <p className="text-xs text-muted-foreground">
        How to read: bars to the right raise this case's model score, bars to the left lower it. Values are contributions in log-odds units.
      </p>
    </div>
  );
}

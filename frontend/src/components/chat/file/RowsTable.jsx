/**
 * Table of scored rows from a file analysis (T18, FR004, FR005): where the row sits in the file,
 * its model score in Geist Mono, the review label (icon and text), the top factors with arrows,
 * and "Ask about this row". Shows 10 rows first with "Show all"; the table scrolls inside its
 * own frame so the page never scrolls sideways (NFR006).
 */
import { useState } from 'react';

import DataTable from '../../../charts/DataTable.jsx';
import { ArrowDown, ArrowUp, Sparkle } from '../../icons.js';
import LabelBadge from '../../LabelBadge.jsx';
import { Button } from '../../ui/button.jsx';

/** Rows shown before "Show all". */
const FIRST = 10;

/**
 * @param {{factors?: Array<{field: string, label: string, direction: string}>}} props Row factors.
 * @returns {JSX.Element} A short list of factors, or a note when none were listed.
 */
function RowFactors({ factors = [] }) {
  if (factors.length === 0) return <span className="text-muted-foreground">Not listed</span>;
  return (
    <ul className="flex min-w-48 flex-col gap-0.5">
      {factors.map((f) => {
        const up = f.direction === 'increases';
        const Icon = up ? ArrowUp : ArrowDown;
        return (
          <li key={f.field} className="flex items-center gap-1">
            <Icon aria-hidden className="size-3.5 shrink-0" />
            <span>{f.label}</span>
            <span className="sr-only">{up ? 'raises the score' : 'lowers the score'}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * @param {object} props
 * @param {Array<object>} props.rows Rows of `applications.rows`, highest score first.
 * @param {boolean} props.truncated True when the service scored more rows than it lists.
 * @param {(row: object) => void} props.onAsk Called with a row to ask the assistant about it.
 * @param {boolean} props.disabled True while a request runs.
 * @returns {JSX.Element} The table and its controls.
 */
export default function RowsTable({ rows, truncated, onAsk, disabled }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <div className="flex flex-col gap-2">
      <DataTable
        label="Scored rows"
        heads={['Where', 'Model score', 'Label', 'Top factors', 'Action']}
        maxHeight={all ? 'max-h-96' : undefined}
        rows={shown.map((r) => ({
          key: `${r.where}-${r.row}`,
          cells: [
            <span key="w" className="whitespace-nowrap">{r.where}</span>,
            <span key="s" className="font-mono tabular-nums">{Number(r.score).toFixed(3)}</span>,
            <LabelBadge key="l" label={r.label} />,
            <RowFactors key="f" factors={r.factors} />,
            <Button key="a" variant="outline" size="xs" disabled={disabled} onClick={() => onAsk(r)} aria-label={`Ask about ${r.where}`}>
              <Sparkle data-icon="inline-start" aria-hidden />
              Ask about this row
            </Button>,
          ],
        }))}
      />
      {rows.length > FIRST && (
        <Button variant="link" size="sm" className="h-auto self-start text-xs" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? 'Show first 10' : `Show all ${rows.length} rows`}
        </Button>
      )}
      {truncated && (
        <p className="text-xs text-muted-foreground">More rows were scored than are listed. The list keeps the highest scores.</p>
      )}
    </div>
  );
}

/**
 * Plain data table used by every chart's "View as table" mode (FR007, NFR005): the same numbers
 * as the plot, readable by screen readers and by keyboard. Figure columns are right-aligned in
 * Plex Mono so the digits line up.
 */
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table.jsx';

/**
 * @param {object} props
 * @param {string} props.label Accessible name of the table.
 * @param {string[]} props.heads Column headings.
 * @param {Array<{key: string|number, cells: import('react').ReactNode[]}>} props.rows Body rows.
 * @param {number} [props.figuresFrom] Index of the first figure column; it and later columns are right-aligned.
 * @param {string} [props.maxHeight] Tailwind max-height class for a long table, e.g. "max-h-80".
 * @returns {JSX.Element} The table.
 */
export default function DataTable({ label, heads, rows, figuresFrom = heads.length, maxHeight }) {
  const align = (i) => (i >= figuresFrom ? 'text-right font-mono' : '');
  return (
    <Table
      aria-label={label}
      containerClassName={maxHeight ? `${maxHeight} overflow-y-auto rounded-md border` : 'rounded-md border'}
      // A scrolling table must be reachable by keyboard so its hidden rows can be read.
      containerProps={maxHeight ? { tabIndex: 0, role: 'region', 'aria-label': `${label}, scrollable` } : undefined}
    >
      <TableHeader className={maxHeight ? 'sticky top-0 z-10' : undefined}>
        <TableRow>
          {heads.map((h, i) => <TableHead key={h} className={i >= figuresFrom ? 'text-right' : ''}>{h}</TableHead>)}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key}>
            {r.cells.map((c, i) => <TableCell key={heads[i]} className={align(i)}>{c}</TableCell>)}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

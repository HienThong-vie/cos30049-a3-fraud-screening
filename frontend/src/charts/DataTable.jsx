/**
 * Plain data table used by every chart's "View as table" mode (FR007, NFR005): the same numbers
 * as the plot, readable by screen readers and by keyboard. Figure columns are right-aligned in
 * Plex Mono so the digits line up.
 */
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table.jsx';

/**
 * Rows are {key, cells}; columns from `figuresFrom` on are right-aligned; `maxHeight` is a
 * Tailwind class (e.g. "max-h-80") that makes a long table scroll.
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

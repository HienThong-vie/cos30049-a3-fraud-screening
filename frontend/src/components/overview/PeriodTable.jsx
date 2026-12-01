/**
 * Small table of S01 giving applications, confirmed fraud and fraud rate for the development
 * and test months (FR006). Totals come from the monthly stats response.
 */
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table.jsx';
import ScrollHint from './ScrollHint.jsx';
import { fmtInt, fmtPercent } from '../../utils/overviewStats.js';

/** Column headings; the last three hold figures and are right-aligned. */
const HEADS = ['Period', 'Months', 'Applications', 'Confirmed fraud', 'Fraud rate'];

/**
 * @param {{totals: object}} props Result of summariseMonthlyTotals.
 * @returns {JSX.Element} The table.
 */
export default function PeriodTable({ totals }) {
  const rows = [
    ['Development', totals.devRange, totals.dev],
    ['Test', totals.testRange, totals.test],
  ];
  return (
    <>
      <Table
        aria-label="Applications and fraud by period"
        className="min-w-[460px]"
        containerProps={{ tabIndex: 0, role: 'region', 'aria-label': 'Applications and fraud by period, scrollable' }}
        containerClassName="rounded-xl border bg-card"
      >
        <TableHeader>
          <TableRow>
            {HEADS.map((h, i) => <TableHead key={h} className={i >= 2 ? 'text-right' : ''}>{h}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(([name, r, t]) => (
            <TableRow key={name}>
              <TableHead scope="row" className="h-auto bg-transparent text-ui font-medium text-foreground">{name}</TableHead>
              <TableCell className="font-mono">{r[0]}–{r[1]}</TableCell>
              <TableCell className="text-right font-mono">{fmtInt(t.n)}</TableCell>
              <TableCell className="text-right font-mono">{fmtInt(t.frauds)}</TableCell>
              <TableCell className="text-right font-mono">{fmtPercent(t.ratePct)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ScrollHint />
    </>
  );
}
